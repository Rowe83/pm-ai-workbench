from __future__ import annotations

import uuid
import json
from datetime import datetime, timezone
from typing import Any, Dict, Iterator, List, NoReturn, Optional

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import Response, StreamingResponse
from sqlalchemy import select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.agents import ThinkAgent, get_ai_gateway
from app.agents.gateway import AiGatewayAdapter, AiGatewayError
from app.db import get_db
from app.knowledge.retrieve import NoBizLine
from app.models.studio import StudioThreadScope
from app.models.thread import (
    Thread,
    ThreadMessage,
    ThreadMessageRole,
    ThreadStatus,
)
from app.schemas.thread import (
    AttachNeedIn,
    AttachNeedOut,
    ThreadCreate,
    ThreadDetailOut,
    ThreadListOut,
    ThreadMessageCreate,
    ThreadPatch,
    ThreadSummaryOut,
)
from app.schemas.decision import DecisionOut
from app.services.attach_need import attach_need_from_thread
from app.services.chunk_inject import (
    ChunkOutOfCorpus,
    load_context_block,
    resolve_inject_biz_line_id,
    write_chunk_inject_log,
)
from app.services.delta_propose import dumps_delta_content, heuristic_delta_payload
from app.services.delta_resolve import accept_delta_message, reject_delta_message
from app.services.decisions import serialize_decision
from app.services.need_query import resolve_biz_line_id
from app.studio.access import guards
from app.studio.access.identity import current_principal
from app.studio.access.policy import Principal

router = APIRouter(prefix="/threads", tags=["threads"])

DEFAULT_THREAD_TITLE = "新对话"
TITLE_MAX_CHARS = 30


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
def list_threads(
    db: Session = Depends(get_db),
    principal: Principal = Depends(current_principal),
) -> dict[str, Any]:
    rows = list(
        db.scalars(select(Thread).order_by(Thread.updated_at.desc())).all()
    )
    # 只列本人会话与经需求读授权的存量绑定会话（02 §5）
    visible = [
        row for row in rows if guards.thread_listed(db, principal, row)
    ]
    return {
        "items": [_serialize_summary(row) for row in visible],
        "total": len(visible),
    }


@router.post("", response_model=ThreadDetailOut, status_code=201)
def create_thread(
    payload: ThreadCreate,
    db: Session = Depends(get_db),
    principal: Principal = Depends(current_principal),
) -> dict[str, Any]:
    title = (payload.title or "").strip() or DEFAULT_THREAD_TITLE
    thread = Thread(
        title=title,
        status=ThreadStatus.open,
        picked=[],
    )
    db.add(thread)
    db.flush()
    # 新会话归属创建主体（thread_scope，01 §二）
    db.add(StudioThreadScope(thread_id=thread.id, owner_id=principal.actor_id))
    db.commit()
    db.refresh(thread)
    return _serialize_detail(thread)


@router.get("/{thread_id}", response_model=ThreadDetailOut)
def get_thread(
    thread_id: uuid.UUID,
    db: Session = Depends(get_db),
    principal: Principal = Depends(current_principal),
) -> dict[str, Any]:
    thread = _get_thread(db, thread_id)
    guards.require_thread_read(db, principal, thread)
    return _serialize_detail(thread)


@router.patch("/{thread_id}", response_model=ThreadSummaryOut)
def patch_thread(
    thread_id: uuid.UUID,
    payload: ThreadPatch,
    db: Session = Depends(get_db),
    principal: Principal = Depends(current_principal),
) -> dict[str, Any]:
    thread = _get_thread(db, thread_id)
    guards.require_thread_write(db, principal, thread)
    data = payload.model_dump(exclude_unset=True)
    if "title" in data and data["title"] is not None:
        data["title"] = data["title"].strip()
    for key, value in data.items():
        setattr(thread, key, value)
    _touch_thread(thread)
    db.commit()
    db.refresh(thread)
    return _serialize_summary(thread)


def _sse(event: str, data: Dict[str, Any]) -> str:
    payload = json.dumps(data, ensure_ascii=False)
    return f"event: {event}\ndata: {payload}\n\n"


def _rule_title(content: str) -> str:
    collapsed = " ".join(content.split())
    if len(collapsed) <= TITLE_MAX_CHARS:
        return collapsed
    return f"{collapsed[:TITLE_MAX_CHARS]}…"


def _load_history(db: Session, thread_id: uuid.UUID) -> List[Dict[str, str]]:
    rows = db.scalars(
        select(ThreadMessage)
        .where(ThreadMessage.thread_id == thread_id)
        .order_by(ThreadMessage.created_at, ThreadMessage.id)
    ).all()
    return [
        {"role": row.role.value, "content": row.content}
        for row in rows
        if row.role in (ThreadMessageRole.user, ThreadMessageRole.assistant)
    ]


def _persist_assistant(
    bind: Any, thread_id: uuid.UUID, content: str
) -> uuid.UUID:
    """Insert the assistant row in a fresh session (request session may be closed)."""
    with Session(bind=bind, autoflush=False, expire_on_commit=False) as session:
        message = ThreadMessage(
            thread_id=thread_id,
            role=ThreadMessageRole.assistant,
            content=content,
            created_at=datetime.now(timezone.utc),
        )
        session.add(message)
        thread = session.get(Thread, thread_id)
        if thread is not None:
            _touch_thread(thread)
        session.commit()
        return message.id


def _persist_delta(
    bind: Any, thread_id: uuid.UUID, content: str
) -> uuid.UUID:
    """Insert the delta row in a fresh session (request session may be closed)."""
    with Session(bind=bind, autoflush=False, expire_on_commit=False) as session:
        message = ThreadMessage(
            thread_id=thread_id,
            role=ThreadMessageRole.delta,
            content=content,
            created_at=datetime.now(timezone.utc),
        )
        session.add(message)
        thread = session.get(Thread, thread_id)
        if thread is not None:
            _touch_thread(thread)
        session.commit()
        return message.id


def _think_event_stream(
    *,
    bind: Any,
    gateway: AiGatewayAdapter,
    thread_id: uuid.UUID,
    user_message_id: uuid.UUID,
    title: str,
    history: List[Dict[str, str]],
    user_text: str,
    need_id: Optional[str] = None,
    context_block: Optional[str] = None,
) -> Iterator[str]:
    yield _sse(
        "meta",
        {
            "thread_id": str(thread_id),
            "user_message_id": str(user_message_id),
            "title": title,
        },
    )
    parts: List[str] = []
    try:
        for delta in ThinkAgent.turn_stream(
            gateway, history, user_text, context_block=context_block
        ):
            if not delta:
                continue
            parts.append(delta)
            yield _sse("token", {"delta": delta})
    except AiGatewayError as exc:
        yield _sse("error", {"code": exc.code, "message": exc.message})
        return
    except Exception as exc:  # noqa: BLE001 — surface unexpected failures as SSE
        yield _sse(
            "error",
            {"code": "INTERNAL_ERROR", "message": str(exc)[:300] or "stream failed"},
        )
        return

    full_text = "".join(parts)
    if not full_text.strip():
        yield _sse(
            "error",
            {"code": "EMPTY_REPLY", "message": "model returned an empty reply"},
        )
        return
    try:
        assistant_id = _persist_assistant(bind, thread_id, full_text)
    except SQLAlchemyError:
        yield _sse(
            "error",
            {"code": "PERSIST_FAILED", "message": "failed to save assistant reply"},
        )
        return
    yield _sse(
        "done",
        {
            "assistant_message_id": str(assistant_id),
            "content": full_text,
            "title": title,
        },
    )

    if need_id:
        payload = heuristic_delta_payload(user_text)
        try:
            delta_id = _persist_delta(
                bind, thread_id, dumps_delta_content(payload)
            )
        except SQLAlchemyError:
            # done already yielded — skip proposal so the turn still succeeds
            return
        yield _sse(
            "proposal",
            {
                "message_id": str(delta_id),
                "decided": payload["decided"],
                "pending": payload["pending"],
                "status": "proposed",
            },
        )


@router.post("/{thread_id}/messages")
def post_thread_message(
    thread_id: uuid.UUID,
    payload: ThreadMessageCreate,
    db: Session = Depends(get_db),
    principal: Principal = Depends(current_principal),
) -> StreamingResponse:
    thread = _get_thread(db, thread_id)
    guards.require_thread_write(db, principal, thread)
    content = payload.content.strip()
    if not content:
        raise HTTPException(status_code=400, detail="EMPTY_CONTENT")

    context_block: Optional[str] = None
    if payload.chunk_ids:
        try:
            biz_line_id = resolve_inject_biz_line_id(
                db,
                need_id=thread.need_id,
                biz_line_id=None if thread.need_id else payload.biz_line_id,
            )
        except NoBizLine as exc:
            raise HTTPException(status_code=400, detail=NoBizLine.code) from exc
        # 注入语料所在业务线必须在授权范围内（02 §5）
        if not guards.line_granted(principal, biz_line_id):
            raise HTTPException(status_code=400, detail=ChunkOutOfCorpus.code)
        try:
            context_block = load_context_block(
                db,
                chunk_ids=payload.chunk_ids,
                biz_line_id=biz_line_id,
            )
        except ChunkOutOfCorpus as exc:
            raise HTTPException(
                status_code=400, detail=ChunkOutOfCorpus.code
            ) from exc
        write_chunk_inject_log(
            db,
            query=payload.retrieve_query,
            need_id=thread.need_id,
            thread_id=thread.id,
            biz_line_id=biz_line_id,
            chunk_ids=payload.chunk_ids,
        )

    history = _load_history(db, thread.id)
    user_message = ThreadMessage(
        thread_id=thread.id,
        role=ThreadMessageRole.user,
        content=content,
        created_at=datetime.now(timezone.utc),
    )
    db.add(user_message)
    if thread.title == DEFAULT_THREAD_TITLE:
        thread.title = _rule_title(content)
    _touch_thread(thread)
    db.commit()

    stream = _think_event_stream(
        bind=db.get_bind(),
        gateway=get_ai_gateway(),
        thread_id=thread.id,
        user_message_id=user_message.id,
        title=thread.title,
        history=history,
        user_text=content,
        need_id=thread.need_id,
        context_block=context_block,
    )
    return StreamingResponse(
        stream,
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@router.post(
    "/{thread_id}/attach-need", response_model=AttachNeedOut, status_code=201
)
def attach_need(
    thread_id: uuid.UUID,
    payload: AttachNeedIn,
    db: Session = Depends(get_db),
    principal: Principal = Depends(current_principal),
) -> dict[str, Any]:
    thread = _get_thread(db, thread_id)
    guards.require_thread_write(db, principal, thread)
    # 目标业务线必须已授权；未授权线与未知线同形（02 §5）
    if payload.biz_code:
        try:
            target_line = resolve_biz_line_id(db, payload.biz_code)
        except KeyError as exc:
            raise HTTPException(
                status_code=400, detail="UNKNOWN_BIZ_CODE"
            ) from exc
        guards.require_lines_granted(
            principal, [target_line], detail="UNKNOWN_BIZ_CODE"
        )
    if payload.additional_biz_codes:
        from app.services.need_biz_lines import resolve_codes_to_ids

        try:
            extra_lines = resolve_codes_to_ids(db, payload.additional_biz_codes)
        except KeyError as exc:
            raise HTTPException(
                status_code=400, detail="UNKNOWN_BIZ_CODE"
            ) from exc
        guards.require_lines_granted(
            principal, extra_lines, detail="UNKNOWN_BIZ_CODE"
        )
    try:
        need, decision = attach_need_from_thread(
            db,
            thread,
            title=payload.title,
            biz_code=payload.biz_code,
            additional_biz_codes=payload.additional_biz_codes,
        )
        # 新需求归属认证主体（01 §二：新草稿 owner 取认证主体）
        need.owner_id = principal.actor_id
    except ValueError as exc:
        db.rollback()
        code = str(exc)
        if code in {
            "NO_PICKED",
            "BIZ_CODE_REQUIRED",
            "UNKNOWN_BIZ_CODE",
        }:
            raise HTTPException(status_code=400, detail=code) from exc
        if code == "ALREADY_ATTACHED":
            raise HTTPException(status_code=409, detail=code) from exc
        raise
    except SQLAlchemyError:
        db.rollback()
        raise
    db.commit()
    db.refresh(thread)
    return {
        "need_id": need.id,
        "decision_id": decision.id,
        "thread": _serialize_summary(thread),
    }


_DELTA_RESOLVE_HTTP = {
    "MESSAGE_NOT_FOUND": 404,
    "THREAD_NOT_FOUND": 404,
    "NOT_DELTA": 400,
    "NO_NEED": 400,
    "EMPTY_DELTA": 400,
    "ALREADY_RESOLVED": 409,
}


def _raise_delta_resolve_error(exc: ValueError) -> NoReturn:
    code = str(exc)
    status = _DELTA_RESOLVE_HTTP.get(code)
    if status is None:
        raise exc
    raise HTTPException(status_code=status, detail=code) from exc


@router.post(
    "/{thread_id}/messages/{message_id}/accept-delta",
    response_model=DecisionOut,
)
def accept_thread_delta(
    thread_id: uuid.UUID,
    message_id: uuid.UUID,
    db: Session = Depends(get_db),
    principal: Principal = Depends(current_principal),
) -> dict[str, Any]:
    thread = _get_thread(db, thread_id)
    guards.require_thread_write(db, principal, thread)
    try:
        row = accept_delta_message(db, thread, message_id)
    except ValueError as exc:
        db.rollback()
        _raise_delta_resolve_error(exc)
    except SQLAlchemyError:
        db.rollback()
        raise
    return serialize_decision(row)


@router.post(
    "/{thread_id}/messages/{message_id}/reject-delta",
    response_model=DecisionOut,
)
def reject_thread_delta(
    thread_id: uuid.UUID,
    message_id: uuid.UUID,
    db: Session = Depends(get_db),
    principal: Principal = Depends(current_principal),
) -> dict[str, Any]:
    thread = _get_thread(db, thread_id)
    guards.require_thread_write(db, principal, thread)
    try:
        row = reject_delta_message(db, thread, message_id)
    except ValueError as exc:
        db.rollback()
        _raise_delta_resolve_error(exc)
    except SQLAlchemyError:
        db.rollback()
        raise
    return serialize_decision(row)


@router.delete("/{thread_id}", status_code=204)
def delete_thread(
    thread_id: uuid.UUID,
    db: Session = Depends(get_db),
    principal: Principal = Depends(current_principal),
) -> Response:
    thread = _get_thread(db, thread_id)
    guards.require_thread_write(db, principal, thread)
    if thread.need_id:
        raise HTTPException(status_code=409, detail="THREAD_ATTACHED")
    db.delete(thread)
    db.commit()
    return Response(status_code=204)
