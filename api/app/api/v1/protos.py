from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.db import get_db
from app.schemas.need_message import NeedMessageOut
from app.schemas.proto import (
    ProtoFinalizeOut,
    ProtoGenerateIn,
    ProtoGenerateOut,
    ProtoNlPatchIn,
    ProtoNlPatchOut,
    ProtoOut,
    ProtoPatchIn,
    ProtoTreePatchIn,
    ProtoTreePatchOut,
    ProtoUndoOut,
)
from app.schemas.proto_preflight import PreflightOut
from app.services.proto_service import (
    InvalidIntent,
    NoDecision,
    NeedNotFound,
    PatchEmpty,
    PatchInvalid,
    PatchMessageRequired,
    ProtoFinal,
    ProtoNoTree,
    ProtoNotFound,
    ProtoPreflightFailed,
    ProtoTreeInvalid,
    ProtoUndoEmpty,
    ProtoValidate,
    finalize_proto,
    generate_proto,
    get_preflight,
    get_proto,
    nl_patch,
    patch_proto,
    serialize_proto,
    tree_patch,
    undo_proto,
)

from app.studio.access import guards
from app.studio.access.identity import current_principal
from app.studio.access.policy import Principal

router = APIRouter(prefix="/needs", tags=["protos"])


@router.post("/{need_id}/proto/generate", response_model=ProtoGenerateOut)
def post_generate_proto(
    need_id: str,
    body: Optional[ProtoGenerateIn] = None,
    db: Session = Depends(get_db),
    principal: Principal = Depends(current_principal),
) -> dict:
    guards.require_need_write(db, principal, need_id)
    layout_intent = body.layoutIntent if body is not None else None
    try:
        proto_row, message = generate_proto(
            db, need_id, layout_intent=layout_intent
        )
    except NeedNotFound as exc:
        raise HTTPException(status_code=404, detail="NEED_NOT_FOUND") from exc
    except NoDecision as exc:
        raise HTTPException(status_code=400, detail="NO_DECISION") from exc
    except InvalidIntent as exc:
        raise HTTPException(status_code=400, detail="PROTO_INTENT") from exc
    except ProtoValidate as exc:
        raise HTTPException(status_code=422, detail="PROTO_VALIDATE") from exc
    except ProtoFinal as exc:
        raise HTTPException(status_code=403, detail="PROTO_FINAL") from exc
    return {
        "proto": ProtoOut.model_validate(serialize_proto(proto_row)),
        "message": NeedMessageOut.model_validate(message),
    }


@router.get("/{need_id}/proto", response_model=ProtoOut)
def read_proto(
    need_id: str,
    db: Session = Depends(get_db),
    principal: Principal = Depends(current_principal),
) -> dict:
    guards.require_need_read(db, principal, need_id)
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
    principal: Principal = Depends(current_principal),
) -> dict:
    guards.require_need_write(db, principal, need_id)
    try:
        row = patch_proto(db, need_id, payload.document)
    except NeedNotFound as exc:
        raise HTTPException(status_code=404, detail="NEED_NOT_FOUND") from exc
    except ProtoNotFound as exc:
        raise HTTPException(status_code=404, detail="PROTO_NOT_FOUND") from exc
    except ProtoFinal as exc:
        raise HTTPException(status_code=403, detail="PROTO_FINAL") from exc
    return ProtoOut.model_validate(serialize_proto(row))


@router.post("/{need_id}/proto/patch", response_model=ProtoNlPatchOut)
def post_nl_patch_proto(
    need_id: str,
    payload: ProtoNlPatchIn,
    db: Session = Depends(get_db),
    principal: Principal = Depends(current_principal),
) -> dict:
    guards.require_need_write(db, principal, need_id)
    try:
        row, change, assistant_text = nl_patch(
            db,
            need_id,
            message=payload.message,
            focus_element_id=payload.focusElementId,
            page_id=payload.pageId,
        )
    except NeedNotFound as exc:
        raise HTTPException(status_code=404, detail="NEED_NOT_FOUND") from exc
    except ProtoNotFound as exc:
        raise HTTPException(status_code=404, detail="PROTO_NOT_FOUND") from exc
    except ProtoFinal as exc:
        raise HTTPException(status_code=403, detail="PROTO_FINAL") from exc
    except PatchMessageRequired as exc:
        raise HTTPException(status_code=400, detail="PATCH_MESSAGE_REQUIRED") from exc
    except PatchEmpty as exc:
        raise HTTPException(status_code=400, detail="PATCH_EMPTY") from exc
    except PatchInvalid as exc:
        raise HTTPException(status_code=400, detail="PATCH_INVALID") from exc
    return {
        "proto": ProtoOut.model_validate(serialize_proto(row)),
        "change": change,
        "assistant_text": assistant_text,
    }


@router.post("/{need_id}/proto/tree-patch", response_model=ProtoTreePatchOut)
def post_tree_patch_proto(
    need_id: str,
    payload: ProtoTreePatchIn,
    db: Session = Depends(get_db),
    principal: Principal = Depends(current_principal),
) -> dict:
    guards.require_need_write(db, principal, need_id)
    try:
        row, change, assistant_text = tree_patch(
            db,
            need_id,
            message=payload.message,
            focus_node_id=payload.focusNodeId,
            focus_element_id=payload.focusElementId,
            page_id=payload.pageId,
        )
    except NeedNotFound as exc:
        raise HTTPException(status_code=404, detail="NEED_NOT_FOUND") from exc
    except ProtoNotFound as exc:
        raise HTTPException(status_code=404, detail="PROTO_NOT_FOUND") from exc
    except ProtoFinal as exc:
        raise HTTPException(status_code=403, detail="PROTO_FINAL") from exc
    except ProtoNoTree as exc:
        raise HTTPException(status_code=400, detail="PROTO_NO_TREE") from exc
    except PatchMessageRequired as exc:
        raise HTTPException(status_code=400, detail="PATCH_MESSAGE_REQUIRED") from exc
    except ProtoTreeInvalid as exc:
        raise HTTPException(status_code=422, detail="PROTO_TREE_INVALID") from exc
    return {
        "proto": ProtoOut.model_validate(serialize_proto(row)),
        "change": change,
        "assistant_text": assistant_text,
    }


@router.post("/{need_id}/proto/undo", response_model=ProtoUndoOut)
def post_undo_proto(
    need_id: str,
    db: Session = Depends(get_db),
    principal: Principal = Depends(current_principal),
) -> dict:
    guards.require_need_write(db, principal, need_id)
    try:
        row, change, assistant_text = undo_proto(db, need_id)
    except NeedNotFound as exc:
        raise HTTPException(status_code=404, detail="NEED_NOT_FOUND") from exc
    except ProtoNotFound as exc:
        raise HTTPException(status_code=404, detail="PROTO_NOT_FOUND") from exc
    except ProtoFinal as exc:
        raise HTTPException(status_code=403, detail="PROTO_FINAL") from exc
    except ProtoUndoEmpty as exc:
        raise HTTPException(status_code=400, detail="PROTO_UNDO_EMPTY") from exc
    return {
        "proto": ProtoOut.model_validate(serialize_proto(row)),
        "change": change,
        "assistant_text": assistant_text,
    }


@router.get("/{need_id}/proto/preflight", response_model=PreflightOut)
def get_proto_preflight(
    need_id: str,
    db: Session = Depends(get_db),
    principal: Principal = Depends(current_principal),
) -> PreflightOut:
    guards.require_need_read(db, principal, need_id)
    try:
        result = get_preflight(db, need_id)
    except NeedNotFound as exc:
        raise HTTPException(status_code=404, detail="NEED_NOT_FOUND") from exc
    except ProtoNotFound as exc:
        raise HTTPException(status_code=404, detail="PROTO_NOT_FOUND") from exc
    return PreflightOut(ok=result.ok, errors=result.errors, warnings=result.warnings)


@router.post("/{need_id}/proto/finalize", response_model=ProtoFinalizeOut)
def post_finalize_proto(
    need_id: str,
    db: Session = Depends(get_db),
    principal: Principal = Depends(current_principal),
) -> dict:
    guards.require_need_write(db, principal, need_id)
    try:
        proto_row, message = finalize_proto(db, need_id)
    except NeedNotFound as exc:
        raise HTTPException(status_code=404, detail="NEED_NOT_FOUND") from exc
    except ProtoNotFound as exc:
        raise HTTPException(status_code=404, detail="PROTO_NOT_FOUND") from exc
    except ProtoPreflightFailed as exc:
        raise HTTPException(
            status_code=400,
            detail={
                "code": "PROTO_PREFLIGHT_FAILED",
                "errors": [i.model_dump() for i in exc.result.errors],
                "warnings": [i.model_dump() for i in exc.result.warnings],
            },
        ) from exc
    out: dict = {
        "proto": ProtoOut.model_validate(serialize_proto(proto_row)),
        "message": None,
    }
    if message is not None:
        out["message"] = NeedMessageOut.model_validate(message)
    return out
