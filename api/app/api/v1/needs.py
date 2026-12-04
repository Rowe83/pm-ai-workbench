from __future__ import annotations

import secrets
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.models.need import Need
from app.schemas.need import NeedCreate, NeedListOut, NeedOut, NeedPatch
from app.schemas.need_library_refs import LibraryRefListOut
from app.services.need_delete import delete_need
from app.services.need_library_refs import list_library_refs
from app.services.need_query import resolve_biz_line_id, serialize_need
from app.services.proto_service import NeedNotFound

router = APIRouter(prefix="/needs", tags=["needs"])


@router.get("", response_model=NeedListOut)
def list_needs(
    archived: Optional[bool] = None,
    db: Session = Depends(get_db),
) -> dict:
    stmt = select(Need).order_by(Need.updated_at.desc())
    if archived is not None:
        stmt = stmt.where(Need.archived.is_(archived))
    rows = list(db.scalars(stmt).all())
    return {
        "items": [serialize_need(db, row) for row in rows],
        "total": len(rows),
    }


@router.get("/{need_id}", response_model=NeedOut)
def get_need(need_id: str, db: Session = Depends(get_db)) -> dict:
    need = db.get(Need, need_id)
    if need is None:
        raise HTTPException(status_code=404, detail="NEED_NOT_FOUND")
    return serialize_need(db, need)


@router.get("/{need_id}/library-refs", response_model=LibraryRefListOut)
def get_need_library_refs(need_id: str, db: Session = Depends(get_db)) -> dict:
    try:
        items = list_library_refs(db, need_id)
    except NeedNotFound as exc:
        raise HTTPException(status_code=404, detail="NEED_NOT_FOUND") from exc
    return {"items": items, "total": len(items)}


@router.post("", response_model=NeedOut, status_code=201)
def create_need(payload: NeedCreate, db: Session = Depends(get_db)) -> dict:
    need_id = (payload.id or "").strip() or f"n_{secrets.token_hex(4)}"
    if db.get(Need, need_id) is not None:
        raise HTTPException(status_code=409, detail="NEED_EXISTS")
    try:
        biz_line_id = resolve_biz_line_id(db, payload.biz_code)
    except KeyError as exc:
        raise HTTPException(status_code=400, detail="BIZ_NOT_FOUND") from exc

    need = Need(
        id=need_id,
        name=payload.name.strip(),
        biz_line_id=biz_line_id,
        owner_id=payload.owner_id,
        has_decision=payload.has_decision,
        proto_ready=payload.proto_ready,
        proto_final=payload.proto_final,
        doc_ready=payload.doc_ready,
        pkg_ready=payload.pkg_ready,
        tracking_ready=payload.tracking_ready,
        ui_link=payload.ui_link,
        archived=payload.archived,
    )
    db.add(need)
    db.flush()
    if biz_line_id is not None:
        from app.services.need_biz_lines import sync_need_biz_lines

        sync_need_biz_lines(db, need, [biz_line_id], primary_id=biz_line_id)
    db.commit()
    db.refresh(need)
    return serialize_need(db, need)


@router.patch("/{need_id}", response_model=NeedOut)
def patch_need(
    need_id: str, payload: NeedPatch, db: Session = Depends(get_db)
) -> dict:
    need = db.get(Need, need_id)
    if need is None:
        raise HTTPException(status_code=404, detail="NEED_NOT_FOUND")

    data = payload.model_dump(exclude_unset=True)
    biz_line_ids = data.pop("biz_line_ids", None)
    primary_biz_line_id = data.pop("primary_biz_line_id", None)
    if "biz_code" in data:
        biz_code = data.pop("biz_code")
        try:
            need.biz_line_id = resolve_biz_line_id(db, biz_code)
        except KeyError as exc:
            raise HTTPException(status_code=400, detail="BIZ_NOT_FOUND") from exc
        if biz_line_ids is None and need.biz_line_id is not None:
            biz_line_ids = [need.biz_line_id]
            primary_biz_line_id = need.biz_line_id
    if "name" in data and data["name"] is not None:
        data["name"] = data["name"].strip()

    for key, value in data.items():
        setattr(need, key, value)

    if biz_line_ids is not None:
        from app.services.need_biz_lines import sync_need_biz_lines

        try:
            sync_need_biz_lines(
                db,
                need,
                biz_line_ids,
                primary_id=primary_biz_line_id,
            )
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc

    db.commit()
    db.refresh(need)
    return serialize_need(db, need)


@router.delete("/{need_id}", status_code=204)
def remove_need(need_id: str, db: Session = Depends(get_db)) -> Response:
    try:
        delete_need(db, need_id)
    except NeedNotFound as exc:
        raise HTTPException(status_code=404, detail="NEED_NOT_FOUND") from exc
    return Response(status_code=204)
