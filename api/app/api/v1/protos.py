from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.db import get_db
from app.schemas.need_message import NeedMessageOut
from app.schemas.proto import (
    ProtoFinalizeOut,
    ProtoGenerateOut,
    ProtoOut,
    ProtoPatchIn,
)
from app.services.proto_service import (
    NoDecision,
    NeedNotFound,
    ProtoFinal,
    ProtoNotFound,
    finalize_proto,
    generate_proto,
    get_proto,
    patch_proto,
    serialize_proto,
)

router = APIRouter(prefix="/needs", tags=["protos"])


@router.post("/{need_id}/proto/generate", response_model=ProtoGenerateOut)
def post_generate_proto(need_id: str, db: Session = Depends(get_db)) -> dict:
    try:
        proto_row, message = generate_proto(db, need_id)
    except NeedNotFound as exc:
        raise HTTPException(status_code=404, detail="NEED_NOT_FOUND") from exc
    except NoDecision as exc:
        raise HTTPException(status_code=400, detail="NO_DECISION") from exc
    except ProtoFinal as exc:
        raise HTTPException(status_code=403, detail="PROTO_FINAL") from exc
    return {
        "proto": ProtoOut.model_validate(serialize_proto(proto_row)),
        "message": NeedMessageOut.model_validate(message),
    }


@router.get("/{need_id}/proto", response_model=ProtoOut)
def read_proto(need_id: str, db: Session = Depends(get_db)) -> dict:
    try:
        row = get_proto(db, need_id)
    except NeedNotFound as exc:
        raise HTTPException(status_code=404, detail="NEED_NOT_FOUND") from exc
    except ProtoNotFound as exc:
        raise HTTPException(status_code=404, detail="PROTO_NOT_FOUND") from exc
    return ProtoOut.model_validate(serialize_proto(row))


@router.patch("/{need_id}/proto", response_model=ProtoOut)
def patch_need_proto(
    need_id: str,
    payload: ProtoPatchIn,
    db: Session = Depends(get_db),
) -> dict:
    try:
        row = patch_proto(db, need_id, payload.document)
    except NeedNotFound as exc:
        raise HTTPException(status_code=404, detail="NEED_NOT_FOUND") from exc
    except ProtoNotFound as exc:
        raise HTTPException(status_code=404, detail="PROTO_NOT_FOUND") from exc
    except ProtoFinal as exc:
        raise HTTPException(status_code=403, detail="PROTO_FINAL") from exc
    return ProtoOut.model_validate(serialize_proto(row))


@router.post("/{need_id}/proto/finalize", response_model=ProtoFinalizeOut)
def post_finalize_proto(need_id: str, db: Session = Depends(get_db)) -> dict:
    try:
        proto_row, message = finalize_proto(db, need_id)
    except NeedNotFound as exc:
        raise HTTPException(status_code=404, detail="NEED_NOT_FOUND") from exc
    except ProtoNotFound as exc:
        raise HTTPException(status_code=404, detail="PROTO_NOT_FOUND") from exc
    out: dict = {
        "proto": ProtoOut.model_validate(serialize_proto(proto_row)),
        "message": None,
    }
    if message is not None:
        out["message"] = NeedMessageOut.model_validate(message)
    return out