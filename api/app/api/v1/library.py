from __future__ import annotations

import uuid
from collections import Counter
from typing import Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.knowledge.indexing import count_chunks, reindex_library_item
from app.knowledge.retrieve import (
    CrossKbDenied,
    NoBizLine,
    resolve_effective_biz_line_ids,
    retrieve,
)
from app.models.biz_line import BizLine
from app.models.library import (
    ItemScope,
    ItemStatus,
    ItemType,
    LibraryItem,
    PublicSpace,
    RetrievalMode,
    SensitivityLevel,
    SourceKind,
)
from app.schemas.library import (
    CitationCreate,
    CitationOut,
    ConnectorStatusOut,
    DesignSystemOut,
    LibraryItemCreate,
    LibraryItemListOut,
    LibraryItemOut,
    LibraryItemPatch,
    LibraryNavOut,
    RecalcRefsOut,
    ReindexOut,
    RetrieveRequest,
    RetrieveResponse,
)
from app.seed.design_system import CONNECTOR_STATUS, DESIGN_SYSTEM
from app.services.citations import add_citation, list_citations, recalc_refs
from app.services.library_query import filter_items, serialize_item
from app.services.need_projection import list_archived_need_projections
from app.studio.access import guards
from app.studio.access.identity import current_principal
from app.studio.access.policy import Principal

router = APIRouter(prefix="/library", tags=["library"])


def _require_biz_line(db: Session, principal: Principal, code: str) -> BizLine:
    line = db.scalar(select(BizLine).where(BizLine.code == code))
    if line is None or not guards.line_granted(principal, line.id):
        raise HTTPException(status_code=400, detail="BIZ_NOT_FOUND")
    return line


def _require_item(db: Session, principal: Principal, item_id: uuid.UUID) -> LibraryItem:
    item = db.get(LibraryItem, item_id)
    if item is None or not guards.item_visible(principal, item):
        raise HTTPException(status_code=404, detail="ITEM_NOT_FOUND")
    return item


def _visible_feed(
    db: Session,
    principal: Principal,
    *,
    kb: str = "all",
    item_type: Optional[str] = None,
    q: Optional[str] = None,
) -> list[dict]:
    if kb not in {"all", "design", "general", "need"}:
        line = db.scalar(select(BizLine).where(BizLine.code == kb))
        if line is None or not guards.line_granted(principal, line.id):
            return []

    items = []
    if kb != "need":
        rows = db.scalars(filter_items(db, kb=kb, item_type=item_type, q=q))
        items = [
            serialize_item(db, row) for row in rows
            if guards.item_visible(principal, row)
        ]

    for row in list_archived_need_projections(db, kb=kb, item_type=item_type, q=q):
        if guards.library_row_visible(db, principal, row):
            items.append(row)
    return items


def _create_item(
    db: Session, principal: Principal, payload: LibraryItemCreate
) -> LibraryItem:
    try:
        item_type = ItemType(payload.type)
        source_kind = SourceKind(payload.source_kind)
        level_enum = SensitivityLevel(payload.level)
        status = ItemStatus(payload.status)
        scope = ItemScope(payload.scope)
        public_space = PublicSpace(payload.public_space) if payload.public_space else None
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="INVALID_ENUM") from exc

    biz_line_id = None
    if scope == ItemScope.biz:
        if not payload.biz_code:
            raise HTTPException(status_code=400, detail="BIZ_CODE_REQUIRED")
        biz_line_id = _require_biz_line(db, principal, payload.biz_code).id
    elif public_space is None:
        public_space = PublicSpace.general

    item = LibraryItem(
        biz_line_id=biz_line_id,
        scope=scope,
        public_space=public_space,
        type=item_type,
        title=payload.title.strip(),
        source_kind=source_kind,
        source_uri=payload.source_uri,
        level=level_enum,
        status=status,
        snippet=payload.snippet or "",
        keywords=list(payload.keywords or []),
        body_text=payload.body_text,
        created_by="api",
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    return item


def _reindex_if_published(db: Session, item: LibraryItem) -> LibraryItem:
    if item.status != ItemStatus.published:
        return item
    return reindex_library_item(db, item.id)


@router.get("/nav", response_model=LibraryNavOut)
def library_nav(
    db: Session = Depends(get_db),
    principal: Principal = Depends(current_principal),
) -> dict:
    rows = _visible_feed(db, principal)
    by_line = Counter(row["biz_line_id"] for row in rows)
    by_space = Counter(
        row["public_space"] for row in rows
        if row["scope"] == "public" and row["kind"] == "item"
    )
    lines = db.scalars(select(BizLine).order_by(BizLine.sort_order, BizLine.code))
    need_count = sum(row["kind"] == "need" for row in rows)
    return {
        "all_count": len(rows),
        "biz": [
            {"code": line.code, "name": line.name, "count": by_line[line.id]}
            for line in lines if guards.line_granted(principal, line.id)
        ],
        "common": [
            {"code": "general", "name": "公共通用", "count": by_space["general"]},
            {"code": "design", "name": "设计系统", "count": by_space["design"]},
            {"code": "need", "name": "历史需求", "count": need_count},
        ],
    }


@router.get("/items", response_model=LibraryItemListOut)
def list_library_items(
    kb: str = "all",
    type: Optional[str] = None,
    q: Optional[str] = None,
    page: int = 1,
    page_size: int = 20,
    db: Session = Depends(get_db),
    principal: Principal = Depends(current_principal),
) -> dict:
    if type:
        try:
            ItemType(type)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail="INVALID_TYPE") from exc
    rows = _visible_feed(db, principal, kb=kb, item_type=type, q=q)
    page = max(page, 1)
    page_size = min(max(page_size, 1), 100)
    start = (page - 1) * page_size
    return {
        "items": rows[start : start + page_size],
        "total": len(rows),
        "page": page,
        "page_size": page_size,
    }


@router.get("/items/{item_id}", response_model=LibraryItemOut)
def get_library_item(
    item_id: uuid.UUID,
    db: Session = Depends(get_db),
    principal: Principal = Depends(current_principal),
) -> dict:
    item = _require_item(db, principal, item_id)
    if item.status != ItemStatus.published:
        raise HTTPException(status_code=403, detail="ITEM_NOT_PUBLISHED")
    return serialize_item(db, item, include_body=True)


@router.post("/items", response_model=LibraryItemOut, status_code=201)
def create_library_item(
    payload: LibraryItemCreate,
    db: Session = Depends(get_db),
    principal: Principal = Depends(current_principal),
) -> dict:
    item = _create_item(db, principal, payload)
    item = _reindex_if_published(db, item)
    return serialize_item(db, item, include_body=True)


@router.post("/items/upload", response_model=LibraryItemOut, status_code=201)
async def upload_library_item(
    title: str = Form(...),
    type: str = Form(...),
    biz_code: str = Form(...),
    level: str = Form("L2"),
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    principal: Principal = Depends(current_principal),
) -> dict:
    from app.knowledge.parsers import ParseError, extract_text
    from app.services.library_summarize import summarize_library_body

    _require_biz_line(db, principal, biz_code)
    raw = await file.read()
    try:
        body_text = extract_text(file.filename, raw)
    except ParseError as exc:
        raise HTTPException(status_code=400, detail=exc.code) from exc

    snippet, keywords = summarize_library_body(body_text)
    payload = LibraryItemCreate(
        title=title,
        type=type,
        biz_code=biz_code,
        snippet=snippet,
        keywords=keywords,
        body_text=body_text,
        level=level,
        source_kind="upload",
        scope="biz",
    )
    item = _create_item(db, principal, payload)
    item = _reindex_if_published(db, item)
    return serialize_item(db, item, include_body=True)


@router.patch("/items/{item_id}", response_model=LibraryItemOut)
def patch_library_item(
    item_id: uuid.UUID,
    payload: LibraryItemPatch,
    db: Session = Depends(get_db),
    principal: Principal = Depends(current_principal),
) -> dict:
    item = _require_item(db, principal, item_id)

    data = payload.model_dump(exclude_unset=True)
    should_reindex = bool({"body_text", "snippet", "status"} & set(data.keys()))
    try:
        if "type" in data and data["type"] is not None:
            item.type = ItemType(data.pop("type"))
        if "level" in data and data["level"] is not None:
            item.level = SensitivityLevel(data.pop("level"))
        if "status" in data and data["status"] is not None:
            item.status = ItemStatus(data.pop("status"))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="INVALID_ENUM") from exc

    for key, value in data.items():
        setattr(item, key, value)

    db.commit()
    db.refresh(item)
    if should_reindex:
        item = _reindex_if_published(db, item)
    return serialize_item(db, item, include_body=True)


@router.post("/items/{item_id}/reindex", response_model=ReindexOut)
def reindex_item(
    item_id: uuid.UUID,
    db: Session = Depends(get_db),
    principal: Principal = Depends(current_principal),
) -> dict:
    item = _require_item(db, principal, item_id)
    item = reindex_library_item(db, item.id)
    return {
        "id": item.id,
        "index_status": (
            item.index_status.value
            if hasattr(item.index_status, "value")
            else item.index_status
        ),
        "chunk_count": count_chunks(db, item.id),
    }


@router.get("/design-system", response_model=DesignSystemOut)
def get_design_system() -> dict:
    return DESIGN_SYSTEM


@router.get("/connector-status", response_model=ConnectorStatusOut)
def get_connector_status() -> dict:
    return CONNECTOR_STATUS


@router.post("/retrieve", response_model=RetrieveResponse)
def retrieve_library(
    payload: RetrieveRequest,
    db: Session = Depends(get_db),
    principal: Principal = Depends(current_principal),
) -> dict:
    if payload.need_id:
        guards.require_need_read(db, principal, payload.need_id)
    if payload.biz_line_id:
        guards.require_lines_granted(
            principal, [payload.biz_line_id], detail=CrossKbDenied.code, status_code=403
        )
    mode_name = (payload.modes or ["hybrid"])[0]
    try:
        mode = RetrievalMode(mode_name)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="INVALID_MODE") from exc
    try:
        corpus = resolve_effective_biz_line_ids(
            db, need_id=payload.need_id, biz_line_id=payload.biz_line_id
        )
        guards.require_lines_granted(
            principal, corpus, detail=CrossKbDenied.code, status_code=403
        )
        hits, resolved, used_mode, degraded = retrieve(
            db,
            query=payload.query,
            need_id=payload.need_id,
            biz_line_id=payload.biz_line_id,
            top_k=payload.top_k,
            mode=mode,
            actor_user_id=principal.actor_id,
            include_public=payload.include_public,
        )
    except NoBizLine as exc:
        raise HTTPException(status_code=400, detail=exc.code) from exc
    except CrossKbDenied as exc:
        raise HTTPException(status_code=403, detail=exc.code) from exc

    return {
        "hits": hits,
        "biz_line_id": resolved,
        "mode": used_mode.value if hasattr(used_mode, "value") else used_mode,
        "degraded": degraded,
    }


@router.get("/items/{item_id}/citations", response_model=list[CitationOut])
def get_item_citations(
    item_id: uuid.UUID,
    db: Session = Depends(get_db),
    principal: Principal = Depends(current_principal),
) -> list:
    _require_item(db, principal, item_id)
    rows = list_citations(db, item_id)
    return [
        {
            "id": row.id,
            "library_item_id": row.library_item_id,
            "consumer_type": (
                row.consumer_type.value
                if hasattr(row.consumer_type, "value")
                else row.consumer_type
            ),
            "consumer_id": row.consumer_id,
            "created_at": row.created_at,
        }
        for row in rows
    ]


@router.post("/items/{item_id}/citations", response_model=CitationOut, status_code=201)
def create_item_citation(
    item_id: uuid.UUID,
    payload: CitationCreate,
    db: Session = Depends(get_db),
    principal: Principal = Depends(current_principal),
) -> dict:
    _require_item(db, principal, item_id)
    try:
        row = add_citation(
            db,
            item_id=item_id,
            consumer_type=payload.consumer_type,
            consumer_id=payload.consumer_id,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="INVALID_ENUM") from exc
    return {
        "id": row.id,
        "library_item_id": row.library_item_id,
        "consumer_type": (
            row.consumer_type.value
            if hasattr(row.consumer_type, "value")
            else row.consumer_type
        ),
        "consumer_id": row.consumer_id,
        "created_at": row.created_at,
    }


@router.post("/items/{item_id}/recalc-refs", response_model=RecalcRefsOut)
def recalc_item_refs(
    item_id: uuid.UUID,
    db: Session = Depends(get_db),
    principal: Principal = Depends(current_principal),
) -> dict:
    _require_item(db, principal, item_id)
    try:
        item = recalc_refs(db, item_id)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail="ITEM_NOT_FOUND") from exc
    return {
        "id": item.id,
        "ref_count": item.ref_count,
        "stale": item.stale,
        "stale_note": item.stale_note,
    }
