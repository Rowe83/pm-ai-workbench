from __future__ import annotations

import json
import uuid
from typing import Any, Dict, List

from sqlalchemy.orm import Session

from app.models.decision import Decision
from app.models.need import Need
from app.models.thread import Thread, ThreadMessage, ThreadMessageRole
from app.services.decisions import (
    accept_delta,
    get_decision_for_need,
    reject_delta,
)


def _parse_delta_payload(message: ThreadMessage) -> Dict[str, Any]:
    if message.role != ThreadMessageRole.delta:
        raise ValueError("NOT_DELTA")
    try:
        payload = json.loads(message.content)
    except (TypeError, json.JSONDecodeError) as exc:
        raise ValueError("NOT_DELTA") from exc
    if not isinstance(payload, dict):
        raise ValueError("NOT_DELTA")
    return payload


def _load_message(
    db: Session, thread_id: uuid.UUID, message_id: uuid.UUID
) -> ThreadMessage:
    message = db.get(ThreadMessage, message_id)
    if message is None or message.thread_id != thread_id:
        raise ValueError("MESSAGE_NOT_FOUND")
    return message


def _load_need_and_decision(
    db: Session, thread: Thread
) -> tuple[Need, Decision]:
    if not thread.need_id:
        raise ValueError("NO_NEED")
    need = db.get(Need, thread.need_id)
    if need is None:
        raise ValueError("NO_NEED")
    decision = get_decision_for_need(db, need.id)
    if decision is None:
        raise ValueError("NO_NEED")
    return need, decision


def _items_list(payload: Dict[str, Any], key: str) -> List[Any]:
    raw = payload.get(key) or []
    if not isinstance(raw, list):
        return []
    return list(raw)


def _set_status(message: ThreadMessage, payload: Dict[str, Any], status: str) -> None:
    updated = dict(payload)
    updated["status"] = status
    message.content = json.dumps(updated, ensure_ascii=False)


def accept_delta_message(
    db: Session, thread: Thread, message_id: uuid.UUID
) -> Decision:
    message = _load_message(db, thread.id, message_id)
    payload = _parse_delta_payload(message)
    status = str(payload.get("status") or "")
    if status in ("accepted", "rejected"):
        raise ValueError("ALREADY_RESOLVED")
    if status != "proposed":
        raise ValueError("ALREADY_RESOLVED")

    decided = _items_list(payload, "decided")
    pending = _items_list(payload, "pending")
    if not decided and not pending:
        raise ValueError("EMPTY_DELTA")

    need, decision = _load_need_and_decision(db, thread)
    accept_delta(
        db, need, decision, decided=decided, pending=pending, commit=False
    )
    _set_status(message, payload, "accepted")
    db.commit()
    db.refresh(decision)
    return decision


def reject_delta_message(
    db: Session, thread: Thread, message_id: uuid.UUID
) -> Decision:
    message = _load_message(db, thread.id, message_id)
    payload = _parse_delta_payload(message)
    status = str(payload.get("status") or "")
    if status in ("accepted", "rejected"):
        raise ValueError("ALREADY_RESOLVED")
    if status != "proposed":
        raise ValueError("ALREADY_RESOLVED")

    decided = _items_list(payload, "decided")
    pending = _items_list(payload, "pending")
    items = decided + pending
    if not items:
        raise ValueError("EMPTY_DELTA")

    need, decision = _load_need_and_decision(db, thread)
    reject_delta(db, need, decision, items=items, commit=False)
    _set_status(message, payload, "rejected")
    db.commit()
    db.refresh(decision)
    return decision
