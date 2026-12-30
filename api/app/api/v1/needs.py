from __future__ import annotations

import secrets
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.models.library import LibraryItem
from app.models.need import Need
from app.schemas.need import NeedCreate, NeedListOut, NeedOut, NeedPatch
from app.schemas.need_library_refs import LibraryRefListOut
from app.services.need_delete import NeedDeleteRestricted, delete_need
from app.services.need_library_refs import list_library_refs
from app.services.need_query import resolve_biz_line_id, serialize_need
from app.services.proto_service import NeedNotFound
from app.studio.access import guards
from app.studio.access.identity import current_principal
from app.studio.access.policy import Principal

router = APIRouter(prefix="/needs", tags=["needs"])


@router.get("", response_model=NeedListOut)
def list_needs(
    archived: Optional[bool] = None,
    db: Session = Depends(get_db),
    principal: Principal = Depends(current_principal),
) -> dict:
    stmt = select(Need).order_by(Need.updated_at.desc())
    if archived is not None:
        stmt = stmt.where(Need.archived.is_(archived))
    rows = list(db.scalars(stmt).all())
    # 与 studio 相同的读策略：他线对象与同线私稿不进旧列表（02 §5）
    items = [
        serialize_need(db, row)
        for row in rows
        if guards.need_readable(db, principal, row)
    ]
    return {
        "items": items,
        "total": len(items),
    }


@router.get("/{need_id}", response_model=NeedOut)
def get_need(
    need_id: str,
    db: Session = Depends(get_db),
    principal: Principal = Depends(current_principal),
) -> dict:
    need = guards.require_need_read(db, principal, need_id)
    return serialize_need(db, need)


@router.get("/{need_id}/library-refs", response_model=LibraryRefListOut)
def get_need_library_refs(
    need_id: str,
    db: Session = Depends(get_db),
    principal: Principal = Depends(current_principal),
) -> dict:
    guards.require_need_read(db, principal, need_id)
    try:
        refs = list_library_refs(db, need_id)
    except NeedNotFound as exc:
        raise HTTPException(status_code=404, detail="NEED_NOT_FOUND") from exc
    items = []
    for ref in refs:
        item = db.get(LibraryItem, ref.library_item_id)
        if item is not None and guards.item_visible(principal, item):
            items.append(ref)
    return {"items": items, "total": len(items)}


@router.post("", response_model=NeedOut, status_code=201)
def create_need(
    payload: NeedCreate,
    db: Session = Depends(get_db),
    principal: Principal = Depends(current_principal),
) -> dict:
    need_id = (payload.id or "").strip() or f"n_{secrets.token_hex(4)}"
    if db.get(Need, need_id) is not None:
        raise HTTPException(status_code=409, detail="NEED_EXISTS")
    try:
        biz_line_id = resolve_biz_line_id(db, payload.biz_code)
    except KeyError as exc:
        raise HTTPException(status_code=400, detail="BIZ_NOT_FOUND") from exc
    # 未授权业务线与未知业务线同形响应，不给出存在性提示（02 §5）
    guards.require_lines_granted(principal, [biz_line_id], detail="BIZ_NOT_FOUND")

    need = Need(
        id=need_id,
        name=payload.name.strip(),
        biz_line_id=biz_line_id,
        # 归属取认证主体，禁止从请求体接受 ownerId（01 §一）
        owner_id=principal.actor_id,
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
    need_id: str,
    payload: NeedPatch,
    db: Session = Depends(get_db),
    principal: Principal = Depends(current_principal),
) -> dict:
    need = guards.require_need_write(db, principal, need_id)

    data = payload.model_dump(exclude_unset=True)
    # 归属由身份决定，不接受客户端改写（01 §一：禁止从请求体接受 ownerId）
    data.pop("owner_id", None)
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
    # 主线与关联线都必须在授权范围内（02 §5）
    guards.require_lines_granted(principal, [need.biz_line_id], detail="BIZ_NOT_FOUND")
    guards.require_lines_granted(principal, biz_line_ids or [], detail="BIZ_NOT_FOUND")
    guards.require_lines_granted(
        principal, [primary_biz_line_id] if primary_biz_line_id else []
    )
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
def remove_need(
    need_id: str,
    db: Session = Depends(get_db),
    principal: Principal = Depends(current_principal),
) -> Response:
    # 是否可删由 studio 引用检查裁决（409 NEED_IN_USE），此处只验写权限
    guards.require_need_write(db, principal, need_id, managed_check=False)
    try:
        delete_need(db, need_id)
    except NeedNotFound as exc:
        raise HTTPException(status_code=404, detail="NEED_NOT_FOUND") from exc
    except NeedDeleteRestricted as exc:
        # 旧硬删入口对 studio 托管对象返回 409，另行归档（01 §二）
        raise HTTPException(status_code=409, detail="NEED_IN_USE") from exc
    return Response(status_code=204)
