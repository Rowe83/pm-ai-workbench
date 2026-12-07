from __future__ import annotations

import secrets
import uuid
from datetime import datetime, timezone
from typing import Optional, Tuple

from sqlalchemy.orm import Session

from app.models.decision import Decision
from app.models.need import Need
from app.models.thread import (
    Thread,
    ThreadMessage,
    ThreadMessageRole,
    ThreadStatus,
)
from app.services.decisions import create_decision
from app.services.need_messages import add_attach_opener
from app.services.need_query import resolve_biz_line_id

DEFAULT_NEED_NAME = "未命名需求"


def _normalize_title(title: Optional[str], thread: Thread) -> str:
    raw = title if title is not None and title.strip() else thread.title
    name = (raw or "").strip().rstrip("?？").strip()
    return name or DEFAULT_NEED_NAME


def _picked_point_texts(thread: Thread) -> list[str]:
    """Resolve thread.picked into decision texts.

    Frontend may store:
    - message ids → use full message content
    - `{messageId}::{pointText}` pickable-point keys → use pointText
    - plain text (tests/legacy) → keep as-is
    """
    if not isinstance(thread.picked, list):
        return []
    by_id = {
        str(message.id): (message.content or "").strip()
        for message in thread.messages
    }
    texts: list[str] = []
    for raw in thread.picked:
        key = str(raw).strip()
        if not key:
            continue
        if key in by_id:
            content = by_id[key]
            if content:
                texts.append(content)
            continue
        if "::" in key:
            message_id, _, point_text = key.partition("::")
            point = point_text.strip()
            if message_id in by_id and point:
                texts.append(point)
                continue
        texts.append(key)
    return texts


def attach_need_from_thread(
    db: Session,
    thread: Thread,
    title: Optional[str] = None,
    biz_code: Optional[str] = None,
    additional_biz_codes: Optional[list[str]] = None,
) -> Tuple[Need, Decision]:
    """Create Need + Decision draft from thread.picked and link the thread.

    Does NOT commit: the caller owns the single transaction.
    Raises ValueError(
        "NO_PICKED" | "ALREADY_ATTACHED" | "BIZ_CODE_REQUIRED" | "UNKNOWN_BIZ_CODE"
    ).
    """
    if thread.need_id:
        raise ValueError("ALREADY_ATTACHED")
    picked = _picked_point_texts(thread)
    if not picked:
        raise ValueError("NO_PICKED")

    code = (biz_code or "").strip()
    if not code:
        raise ValueError("BIZ_CODE_REQUIRED")
    try:
        biz_line_id: Optional[uuid.UUID] = resolve_biz_line_id(db, code)
    except KeyError as exc:
        raise ValueError("UNKNOWN_BIZ_CODE") from exc
    if biz_line_id is None:
        raise ValueError("BIZ_CODE_REQUIRED")

    from app.services.need_biz_lines import resolve_codes_to_ids, sync_need_biz_lines

    extra_ids: list[uuid.UUID] = []
    if additional_biz_codes:
        try:
            extra_ids = resolve_codes_to_ids(db, additional_biz_codes)
        except KeyError as exc:
            raise ValueError("UNKNOWN_BIZ_CODE") from exc

    need = Need(
        id=f"n_{secrets.token_hex(4)}",
        name=_normalize_title(title, thread),
        biz_line_id=biz_line_id,
        has_decision=True,
    )
    db.add(need)
    db.flush()
    sync_need_biz_lines(
        db,
        need,
        [biz_line_id, *extra_ids],
        primary_id=biz_line_id,
    )

    decision = create_decision(
        db,
        need,
        thread_id=str(thread.id),
        decided=[{"text": p} for p in picked],
        commit=False,
    )

    thread.need_id = need.id
    thread.status = ThreadStatus.done
    thread.updated_at = datetime.now(timezone.utc)
    db.add(
        ThreadMessage(
            thread_id=thread.id,
            role=ThreadMessageRole.system,
            content=f"已挂到需求「{need.name}」",
            created_at=datetime.now(timezone.utc),
        )
    )
    db.flush()
    add_attach_opener(db, need)
    return need, decision
