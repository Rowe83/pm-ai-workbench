from __future__ import annotations

from typing import Any, Tuple

from sqlalchemy.orm import Session

from app.agents.proto_agent import ProtoAgent
from app.models.need import Need
from app.models.need_message import NeedMessage, NeedMessageRole
from app.models.proto import Proto, ProtoStatus
from app.services.decisions import get_decision_for_need


class NeedNotFound(Exception):
    pass


class NoDecision(Exception):
    pass


class ProtoNotFound(Exception):
    pass


class ProtoFinal(Exception):
    pass


def _decided_nonempty(db: Session, need_id: str) -> list[Any]:
    row = get_decision_for_need(db, need_id)
    if row is None:
        return []
    decided = list(row.decided or [])
    out: list[Any] = []
    for item in decided:
        if isinstance(item, dict):
            text = str(item.get("text") or "").strip()
        else:
            text = str(item).strip()
        if text:
            out.append(item)
    return out


def _page_count(document: dict[str, Any]) -> int:
    pages = document.get("pages")
    if isinstance(pages, list):
        return len(pages)
    return 0


def serialize_proto(row: Proto) -> dict[str, Any]:
    return {
        "id": row.id,
        "need_id": row.need_id,
        "status": row.status.value if isinstance(row.status, ProtoStatus) else row.status,
        "version": row.version,
        "document": row.document,
        "created_at": row.created_at,
        "updated_at": row.updated_at,
    }


def get_proto(db: Session, need_id: str) -> Proto:
    need = db.get(Need, need_id)
    if need is None:
        raise NeedNotFound
    row = db.query(Proto).filter(Proto.need_id == need_id).one_or_none()
    if row is None:
        raise ProtoNotFound
    return row


def generate_proto(
    db: Session,
    need_id: str,
    *,
    agent: ProtoAgent | None = None,
) -> Tuple[Proto, NeedMessage]:
    need = db.get(Need, need_id)
    if need is None:
        raise NeedNotFound
    decided = _decided_nonempty(db, need_id)
    if not decided:
        raise NoDecision
    existing = db.query(Proto).filter(Proto.need_id == need_id).one_or_none()
    if existing is not None and existing.status == ProtoStatus.final:
        raise ProtoFinal

    version = (existing.version + 1) if existing is not None else 1
    proto_agent = agent or ProtoAgent()
    document = proto_agent.generate(
        need_id=need_id,
        version=version,
        decided=decided,
    )

    if existing is None:
        row = Proto(
            need_id=need_id,
            status=ProtoStatus.explore,
            version=version,
            document=document,
        )
        db.add(row)
    else:
        existing.status = ProtoStatus.explore
        existing.version = version
        existing.document = document
        row = existing

    need.proto_ready = True
    page_count = _page_count(document)
    message = NeedMessage(
        need_id=need_id,
        role=NeedMessageRole.proto,
        content=f"探索稿 v{version} · {page_count} 屏",
        meta={"command": "gen_proto", "version": version},
    )
    db.add(message)
    db.commit()
    db.refresh(row)
    db.refresh(message)
    return row, message


def patch_proto(db: Session, need_id: str, document: dict[str, Any]) -> Proto:
    need = db.get(Need, need_id)
    if need is None:
        raise NeedNotFound
    row = db.query(Proto).filter(Proto.need_id == need_id).one_or_none()
    if row is None:
        raise ProtoNotFound
    if row.status == ProtoStatus.final:
        raise ProtoFinal
    row.document = document
    db.commit()
    db.refresh(row)
    return row


def finalize_proto(db: Session, need_id: str) -> Tuple[Proto, NeedMessage | None]:
    need = db.get(Need, need_id)
    if need is None:
        raise NeedNotFound
    row = db.query(Proto).filter(Proto.need_id == need_id).one_or_none()
    if row is None:
        raise ProtoNotFound
    if row.status == ProtoStatus.final:
        db.refresh(row)
        return row, None

    row.status = ProtoStatus.final
    doc = dict(row.document or {})
    doc["status"] = "final"
    row.document = doc
    need.proto_final = True

    version = row.version
    page_count = _page_count(doc)
    message = NeedMessage(
        need_id=need_id,
        role=NeedMessageRole.proto,
        content=f"已定稿 v{version} · {page_count} 屏",
        meta={"command": "finalize_proto", "version": version},
    )
    db.add(message)
    db.commit()
    db.refresh(row)
    db.refresh(message)
    return row, message