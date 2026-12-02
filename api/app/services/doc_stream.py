"""SSE framing + worker for streaming a doc draft.

`generate_doc` is synchronous (blocking LLM calls + DB), so it runs in a worker
thread with its own Session; the response generator drains a queue and frames
events. The request-scoped Session is never used past the route's pre-check.
"""

from __future__ import annotations

import json
import threading
from queue import Queue
from typing import Any, Iterator, Optional, Tuple

from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.schemas.doc import (
    DocDoneEvent,
    DocErrorEvent,
    DocGapsEvent,
    DocStreamErrorCode,
    DocTokenEvent,
)
from app.services.doc_service import DocGenerationFailed, ProtoNotFinal, generate_doc
from app.services.proto_service import NeedNotFound, ProtoNotFound

_FAILED_MESSAGE = "文档生成失败，请稍后重试"
_QueueItem = Optional[Tuple[str, BaseModel]]  # None marks end of stream


class _StreamCancelled(Exception):
    pass


def sse_frame(event: str, payload: BaseModel) -> str:
    data = payload.model_dump(mode="json", by_alias=True)
    return f"event: {event}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"


def _error(code: DocStreamErrorCode, message: str) -> Tuple[str, BaseModel]:
    return "error", DocErrorEvent(code=code, message=message)


def _run_generation(
    bind: Any, need_id: str, queue: "Queue[_QueueItem]", cancelled: threading.Event
) -> None:
    def on_delta(delta: str) -> None:
        if cancelled.is_set():
            raise _StreamCancelled
        if delta:
            queue.put(("token", DocTokenEvent(delta=delta)))

    try:
        with Session(bind=bind, autoflush=False, expire_on_commit=False) as session:
            message, gaps = generate_doc(session, need_id, on_delta=on_delta)
            message_id = str(message.id)
        queue.put(("gaps", DocGapsEvent(gaps=gaps)))
        queue.put(("done", DocDoneEvent(message_id=message_id)))
    except ProtoNotFinal:
        queue.put(_error("PROTO_NOT_FINAL", "原型未定稿"))
    except NeedNotFound:
        queue.put(_error("NEED_NOT_FOUND", "需求不存在"))
    except ProtoNotFound:
        queue.put(_error("PROTO_NOT_FOUND", "原型不存在"))
    except DocGenerationFailed:
        queue.put(_error("DOC_GENERATION_FAILED", _FAILED_MESSAGE))
    except Exception:  # noqa: BLE001 — never leave the stream without a terminal event
        queue.put(_error("DOC_GENERATION_FAILED", _FAILED_MESSAGE))
    finally:
        queue.put(None)


def iter_doc_events(bind: Any, need_id: str) -> Iterator[str]:
    queue: "Queue[_QueueItem]" = Queue()
    cancelled = threading.Event()
    worker = threading.Thread(
        target=_run_generation, args=(bind, need_id, queue, cancelled), daemon=True
    )
    worker.start()
    try:
        while True:
            item = queue.get()
            if item is None:
                return
            yield sse_frame(*item)
    finally:
        cancelled.set()
