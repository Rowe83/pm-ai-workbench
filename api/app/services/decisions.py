from __future__ import annotations

import secrets
from typing import Any, Dict, List, Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.decision import Decision
from app.models.need import Need


def _item_text(item: Any) -> str:
    if isinstance(item, dict):
        return str(item.get("text") or "").strip()
    return str(item).strip()


def _dedupe_append(target: List[Any], incoming: List[Any]) -> List[Any]:
    existing = {_item_text(row) for row in target if _item_text(row)}
    out = list(target)
    for item in incoming:
        text = _item_text(item)
        if not text or text in existing:
            continue
        if isinstance(item, dict):
            row = dict(item)
            row.setdefault("text", text)
            out.append(row)
        else:
            out.append({"text": text})
        existing.add(text)
    return out


def get_decision_for_need(db: Session, need_id: str) -> Optional[Decision]:
    return db.scalar(select(Decision).where(Decision.need_id == need_id))


def serialize_decision(row: Decision) -> Dict[str, Any]:
    return {
        "id": row.id,
        "need_id": row.need_id,
        "thread_id": row.thread_id,
        "title": row.title,
        "version": row.version,
        "decided": list(row.decided or []),
        "rejected": list(row.rejected or []),
        "pending": list(row.pending or []),
        "sources": list(row.sources or []),
        "revision": row.revision,
        "created_at": row.created_at,
        "updated_at": row.updated_at,
    }


def sync_need_has_decision(db: Session, need: Need, decision: Decision) -> None:
    need.has_decision = len(decision.decided or []) > 0


def create_decision(
    db: Session,
    need: Need,
    *,
    title: Optional[str] = None,
    version: str = "v1",
    thread_id: Optional[str] = None,
    decided: Optional[List[Any]] = None,
    rejected: Optional[List[Any]] = None,
    pending: Optional[List[Any]] = None,
    sources: Optional[List[Any]] = None,
    decision_id: Optional[str] = None,
    commit: bool = True,
) -> Decision:
    if get_decision_for_need(db, need.id) is not None:
        raise ValueError("DECISION_EXISTS")
    row = Decision(
        id=decision_id or f"dc_{secrets.token_hex(4)}",
        need_id=need.id,
        thread_id=thread_id,
        title=title or f"{need.name} · 结论",
        version=version,
        decided=list(decided or []),
        rejected=list(rejected or []),
        pending=list(pending or []),
        sources=list(sources or []),
        revision=1,
    )
    db.add(row)
    sync_need_has_decision(db, need, row)
    if not commit:
        db.flush()
        return row
    db.commit()
    db.refresh(row)
    db.refresh(need)
    return row


def patch_decision(
    db: Session,
    need: Need,
    decision: Decision,
    *,
    title: Optional[str] = None,
    version: Optional[str] = None,
    thread_id: Optional[str] = None,
    decided: Optional[List[Any]] = None,
    rejected: Optional[List[Any]] = None,
    pending: Optional[List[Any]] = None,
    sources: Optional[List[Any]] = None,
) -> Decision:
    if title is not None:
        decision.title = title
    if version is not None:
        decision.version = version
    if thread_id is not None:
        decision.thread_id = thread_id
    if decided is not None:
        decision.decided = list(decided)
    if rejected is not None:
        decision.rejected = list(rejected)
    if pending is not None:
        decision.pending = list(pending)
    if sources is not None:
        decision.sources = list(sources)
    decision.revision = int(decision.revision or 1) + 1
    sync_need_has_decision(db, need, decision)
    db.commit()
    db.refresh(decision)
    db.refresh(need)
    return decision


def accept_delta(
    db: Session,
    need: Need,
    decision: Decision,
    *,
    decided: List[Any],
    pending: List[Any],
    commit: bool = True,
) -> Decision:
    decision.decided = _dedupe_append(list(decision.decided or []), decided)
    decision.pending = _dedupe_append(list(decision.pending or []), pending)
    decision.revision = int(decision.revision or 1) + 1
    sync_need_has_decision(db, need, decision)
    if not commit:
        db.flush()
        return decision
    db.commit()
    db.refresh(decision)
    db.refresh(need)
    return decision


def reject_delta(
    db: Session,
    need: Need,
    decision: Decision,
    *,
    items: List[Any],
    commit: bool = True,
) -> Decision:
    normalized: List[Any] = []
    for item in items:
        if isinstance(item, dict):
            row = dict(item)
            row.setdefault("text", _item_text(item))
            if "why" not in row and "reason" in row:
                row["why"] = row.get("reason")
            normalized.append(row)
        else:
            normalized.append({"text": str(item), "why": "工作区否决"})
    decision.rejected = _dedupe_append(list(decision.rejected or []), normalized)

    reject_texts = {_item_text(item) for item in normalized if _item_text(item)}
    decision.pending = [
        row
        for row in list(decision.pending or [])
        if _item_text(row) not in reject_texts
    ]
    decision.revision = int(decision.revision or 1) + 1
    sync_need_has_decision(db, need, decision)
    if not commit:
        db.flush()
        return decision
    db.commit()
    db.refresh(decision)
    db.refresh(need)
    return decision
