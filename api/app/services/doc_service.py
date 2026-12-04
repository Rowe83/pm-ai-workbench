from __future__ import annotations

from typing import Any, Callable, Dict, List, Optional, Tuple

from sqlalchemy.orm import Session

from app.agents.doc_agent import DocAgent
from app.agents.gateway import get_ai_gateway
from app.models.decision import Decision
from app.models.need import Need
from app.models.need_message import NeedMessage, NeedMessageRole
from app.models.proto import Proto, ProtoStatus
from app.schemas.doc import DocAgentInput, Gap
from app.services.decisions import get_decision_for_need
from app.services.doc_structure import validate_doc_structure
from app.services.proto_service import NeedNotFound, ProtoNotFound


class ProtoNotFinal(Exception):
    pass


class DocGenerationFailed(Exception):
    pass


def _decision_dict(decision: Optional[Decision]) -> Optional[Dict[str, Any]]:
    if decision is None:
        return None
    return {
        "title": decision.title,
        "decided": list(decision.decided or []),
        "rejected": list(decision.rejected or []),
        "pending": list(decision.pending or []),
        "sources": list(decision.sources or []),
    }


def _load_final_proto(db: Session, need_id: str) -> Proto:
    if db.get(Need, need_id) is None:
        raise NeedNotFound
    row = db.query(Proto).filter(Proto.need_id == need_id).one_or_none()
    if row is None:
        raise ProtoNotFound
    if row.status != ProtoStatus.final:
        raise ProtoNotFinal
    return row


def _input_for(db: Session, row: Proto) -> DocAgentInput:
    return DocAgentInput(
        decision=_decision_dict(get_decision_for_need(db, row.need_id)),
        document=dict(row.document or {}),
    )


def build_doc_input(db: Session, need_id: str) -> DocAgentInput:
    return _input_for(db, _load_final_proto(db, need_id))


def _next_draft_version(db: Session, need_id: str) -> int:
    rows = (
        db.query(NeedMessage)
        .filter(
            NeedMessage.need_id == need_id,
            NeedMessage.role == NeedMessageRole.doc,
        )
        .all()
    )
    max_v = 0
    for row in rows:
        meta = row.meta or {}
        for key in ("draft_version", "version"):
            value = meta.get(key)
            if isinstance(value, int) and value > max_v:
                max_v = value
    return max_v + 1


def persist_doc_draft(
    db: Session,
    need_id: str,
    *,
    markdown: str,
    gaps: List[Gap],
    proto_version: int,
    draft_version: int,
    structure_warnings: List[str],
) -> NeedMessage:
    need = db.get(Need, need_id)
    if need is None:
        raise NeedNotFound
    message = NeedMessage(
        need_id=need_id,
        role=NeedMessageRole.doc,
        content=markdown,
        meta={
            "command": "gen_doc",
            "gaps": [g.model_dump() for g in gaps],
            "draft_version": draft_version,
            "version": draft_version,
            "proto_version": proto_version,
            "structure_warnings": structure_warnings,
        },
    )
    db.add(message)
    need.doc_ready = True
    db.commit()
    db.refresh(message)
    return message


def generate_doc(
    db: Session,
    need_id: str,
    *,
    on_delta: Optional[Callable[[str], None]] = None,
) -> Tuple[NeedMessage, List[Gap]]:
    row = _load_final_proto(db, need_id)
    inp = _input_for(db, row)
    try:
        gateway = get_ai_gateway()
        markdown = DocAgent.stream_markdown(gateway, inp, on_delta=on_delta)
        if not markdown:
            raise DocGenerationFailed
        gaps = DocAgent.generate_gaps(gateway, inp, markdown)
        structure_warnings = validate_doc_structure(markdown)
        if structure_warnings:
            summary = "；".join(structure_warnings[:3])
            gaps = [
                *gaps,
                Gap(
                    code="UNCLEAR_SCOPE",
                    message=f"文档章节结构需完善：{summary}",
                ),
            ]
    except DocGenerationFailed:
        raise
    except Exception as exc:
        raise DocGenerationFailed from exc
    draft_version = _next_draft_version(db, need_id)
    message = persist_doc_draft(
        db,
        need_id,
        markdown=markdown,
        gaps=gaps,
        proto_version=row.version,
        draft_version=draft_version,
        structure_warnings=structure_warnings,
    )
    return message, gaps
