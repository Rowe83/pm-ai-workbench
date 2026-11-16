from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.models.thread import (
    Thread,
    ThreadMessage,
    ThreadMessageRole,
    ThreadStatus,
)
from app.schemas.thread import (
    ThreadCreate,
    ThreadDetailOut,
    ThreadListOut,
    ThreadMessageCreate,
    ThreadPatch,
    ThreadSummaryOut,
)

router = APIRouter(prefix="/threads", tags=["threads"])

PLACEHOLDER_ASSISTANT = "（占位）AI 回复将在 ThinkAgent（T2）接入后流式生成。"


def _serialize_message(message: ThreadMessage) -> dict[str, Any]:
    return {
        "id": message.id,
        "role": message.role.value,
        "content": message.content,
        "created_at": message.created_at,
    }


def _serialize_summary(thread: Thread) -> dict[str, Any]:
    picked = thread.picked if isinstance(thread.picked, list) else []
    return {
        "id": thread.id,
        "title": thread.title,
        "mode": thread.mode.value,
        "status": thread.status.value,
        "need_id": thread.need_id,
        "picked": list(picked),
        "updated_at": thread.updated_at,
    }


def _serialize_detail(thread: Thread) -> dict[str, Any]:
    return {
        **_serialize_summary(thread),
        "created_at": thread.created_at,
        "messages": [_serialize_message(m) for m in thread.messages],
    }


def _get_thread(db: Session, thread_id: uuid.UUID) -> Thread:
    thread = db.get(Thread, thread_id)
    if thread is None:
        raise HTTPException(status_code=404, detail="THREAD_NOT_FOUND")
    return thread


def _touch_thread(thread: Thread) -> None:
    thread.updated_at = datetime.now(timezone.utc)


@router.get("", response_model=ThreadListOut)
def list_threads(db: Session = Depends(get_db)) -> dict[str, Any]:
    rows = list(
        db.scalars(select(Thread).order_by(Thread.updated_at.desc())).all()
    )
    return {
        "items": [_serialize_summary(row) for row in rows],
        "total": len(rows),
    }


@router.post("", response_model=ThreadDetailOut, status_code=201)
def create_thread(
    payload: ThreadCreate, db: Session = Depends(get_db)
) -> dict[str, Any]:
    title = (payload.title or "").strip() or "新对话"
    thread = Thread(
        title=title,
        status=ThreadStatus.open,
        picked=[],
    )
    db.add(thread)
    db.commit()
    db.refresh(thread)
    return _serialize_detail(thread)


@router.get("/{thread_id}", response_model=ThreadDetailOut)
def get_thread(
    thread_id: uuid.UUID, db: Session = Depends(get_db)
) -> dict[str, Any]:
    thread = _get_thread(db, thread_id)
    return _serialize_detail(thread)


@router.patch("/{thread_id}", response_model=ThreadSummaryOut)
def patch_thread(
    thread_id: uuid.UUID,
    payload: ThreadPatch,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    thread = _get_thread(db, thread_id)
    data = payload.model_dump(exclude_unset=True)
    if "title" in data and data["title"] is not None:
        data["title"] = data["title"].strip()
    for key, value in data.items():
        setattr(thread, key, value)
    _touch_thread(thread)
    db.commit()
    db.refresh(thread)
    return _serialize_summary(thread)


@router.post(
    "/{thread_id}/messages",
    response_model=ThreadDetailOut,
    status_code=201,
)
def post_thread_message(
    thread_id: uuid.UUID,
    payload: ThreadMessageCreate,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    thread = _get_thread(db, thread_id)
    content = payload.content.strip()
    if not content:
        raise HTTPException(status_code=400, detail="EMPTY_CONTENT")

    now = datetime.now(timezone.utc)
    db.add(
        ThreadMessage(
            thread_id=thread.id,
            role=ThreadMessageRole.user,
            content=content,
            created_at=now,
        )
    )
    db.add(
        ThreadMessage(
            thread_id=thread.id,
            role=ThreadMessageRole.assistant,
            content=PLACEHOLDER_ASSISTANT,
            created_at=now + timedelta(microseconds=1),
        )
    )
    _touch_thread(thread)
    db.commit()
    db.refresh(thread)
    return _serialize_detail(thread)