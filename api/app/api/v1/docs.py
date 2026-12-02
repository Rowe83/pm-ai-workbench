from __future__ import annotations

from typing import Any, Dict

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from app.db import get_db
from app.schemas.need_message import NeedMessageOut
from app.services.doc_service import (
    DocGenerationFailed,
    ProtoNotFinal,
    build_doc_input,
    generate_doc,
)
from app.services.doc_stream import iter_doc_events
from app.services.proto_service import NeedNotFound, ProtoNotFound

router = APIRouter(prefix="/needs", tags=["docs"])


@router.post("/{need_id}/doc/generate")
def post_generate_doc(need_id: str, db: Session = Depends(get_db)) -> Dict[str, Any]:
    try:
        message, gaps = generate_doc(db, need_id)
    except NeedNotFound as exc:
        raise HTTPException(status_code=404, detail="NEED_NOT_FOUND") from exc
    except ProtoNotFound as exc:
        raise HTTPException(status_code=404, detail="PROTO_NOT_FOUND") from exc
    except ProtoNotFinal as exc:
        raise HTTPException(status_code=400, detail="PROTO_NOT_FINAL") from exc
    except DocGenerationFailed as exc:
        raise HTTPException(status_code=502, detail="DOC_GENERATION_FAILED") from exc
    return {
        "message": NeedMessageOut.model_validate(message).model_dump(
            by_alias=True, mode="json"
        ),
        "gaps": [g.model_dump() for g in gaps],
    }


@router.post("/{need_id}/doc/stream")
def post_doc_stream(need_id: str, db: Session = Depends(get_db)) -> StreamingResponse:
    try:
        build_doc_input(db, need_id)
    except NeedNotFound as exc:
        raise HTTPException(status_code=404, detail="NEED_NOT_FOUND") from exc
    except ProtoNotFound as exc:
        raise HTTPException(status_code=404, detail="PROTO_NOT_FOUND") from exc
    except ProtoNotFinal as exc:
        raise HTTPException(status_code=400, detail="PROTO_NOT_FINAL") from exc
    return StreamingResponse(
        iter_doc_events(db.get_bind(), need_id),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )
