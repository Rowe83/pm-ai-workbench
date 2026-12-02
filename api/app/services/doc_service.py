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


def persist_doc_draft(
    db: Session, need_id: str, *, markdown: str, gaps: List[Gap], version: int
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
            "version": version,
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
    except DocGenerationFailed:
        raise
    except Exception as exc:
        raise DocGenerationFailed from exc
    message = persist_doc_draft(
        db, need_id, markdown=markdown, gaps=gaps, version=row.version
    )
    return message, gaps
