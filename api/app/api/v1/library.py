from __future__ import annotations

import uuid
from typing import Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.models.biz_line import BizLine
from app.knowledge.indexing import count_chunks, reindex_library_item, zero_embed_fn
from app.knowledge.retrieve import CrossKbDenied, NoBizLine, retrieve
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
from app.services.library_query import build_nav, list_feed, serialize_item

router = APIRouter(prefix="/library", tags=["library"])


def _create_item(db: Session, payload: LibraryItemCreate) -> LibraryItem:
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
        line = db.scalar(select(BizLine).where(BizLine.code == payload.biz_code))
        if line is None:
            raise HTTPException(status_code=400, detail="BIZ_NOT_FOUND")
        biz_line_id = line.id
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
    return reindex_library_item(db, item.id, embed_fn=zero_embed_fn)


@router.get("/nav", response_model=LibraryNavOut)
def library_nav(db: Session = Depends(get_db)) -> dict:
    return build_nav(db)


@router.get("/items", response_model=LibraryItemListOut)
def list_library_items(
    kb: str = "all",
    type: Optional[str] = None,
    q: Optional[str] = None,
    page: int = 1,
    page_size: int = 20,
    db: Session = Depends(get_db),
) -> dict:
    if type:
        try:
            ItemType(type)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail="INVALID_TYPE") from exc
    rows, total = list_feed(
        db, kb=kb, item_type=type, q=q, page=page, page_size=page_size
    )
    return {
        "items": rows,
        "total": total,
        "page": max(page, 1),
        "page_size": min(max(page_size, 1), 100),
    }


@router.get("/items/{item_id}", response_model=LibraryItemOut)
def get_library_item(item_id: uuid.UUID, db: Session = Depends(get_db)) -> dict:
    item = db.get(LibraryItem, item_id)
    if item is None:
        raise HTTPException(status_code=404, detail="ITEM_NOT_FOUND")
    if item.status != ItemStatus.published:
        raise HTTPException(status_code=403, detail="ITEM_NOT_PUBLISHED")
    return serialize_item(db, item, include_body=True)


@router.post("/items", response_model=LibraryItemOut, status_code=201)
def create_library_item(
    payload: LibraryItemCreate,
    db: Session = Depends(get_db),
) -> dict:
    item = _create_item(db, payload)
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
) -> dict:
    raw = await file.read()
    try:
        body_text = raw.decode("utf-8")
    except UnicodeDecodeError:
        body_text = f"[binary upload: {file.filename}]"
    snippet = body_text[:180]
    payload = LibraryItemCreate(
        title=title,
        type=type,
        biz_code=biz_code,
        snippet=snippet,
        body_text=body_text,
        level=level,
        source_kind="upload",
        scope="biz",
    )
    item = _create_item(db, payload)
    item = _reindex_if_published(db, item)
    return serialize_item(db, item, include_body=True)


@router.patch("/items/{item_id}", response_model=LibraryItemOut)
def patch_library_item(
    item_id: uuid.UUID,
    payload: LibraryItemPatch,
    db: Session = Depends(get_db),
) -> dict:
    item = db.get(LibraryItem, item_id)
    if item is None:
        raise HTTPException(status_code=404, detail="ITEM_NOT_FOUND")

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
def reindex_item(item_id: uuid.UUID, db: Session = Depends(get_db)) -> dict:
    item = db.get(LibraryItem, item_id)
    if item is None:
        raise HTTPException(status_code=404, detail="ITEM_NOT_FOUND")
    item = reindex_library_item(db, item.id, embed_fn=zero_embed_fn)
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
def retrieve_library(payload: RetrieveRequest, db: Session = Depends(get_db)) -> dict:
    mode_name = (payload.modes or ["keyword"])[0]
    try:
        mode = RetrievalMode(mode_name)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="INVALID_MODE") from exc
    try:
        hits, resolved = retrieve(
            db,
            query=payload.query,
            need_id=payload.need_id,
            biz_line_id=payload.biz_line_id,
            top_k=payload.top_k,
            mode=mode,
            actor_user_id="dev-user",
        )
    except NoBizLine as exc:
        raise HTTPException(status_code=400, detail=exc.code) from exc
    except CrossKbDenied as exc:
        raise HTTPException(status_code=403, detail=exc.code) from exc

    return {
        "hits": [
            {
                "id": item.id,
                "title": item.title,
                "snippet": item.snippet,
                "level": item.level.value if hasattr(item.level, "value") else item.level,
                "biz_line_id": item.biz_line_id,
                "scope": item.scope.value if hasattr(item.scope, "value") else item.scope,
                "type": item.type.value if hasattr(item.type, "value") else item.type,
            }
            for item in hits
        ],
        "biz_line_id": resolved,
        "mode": mode.value,
    }


@router.get("/items/{item_id}/citations", response_model=list[CitationOut])
def get_item_citations(item_id: uuid.UUID, db: Session = Depends(get_db)) -> list:
    item = db.get(LibraryItem, item_id)
    if item is None:
        raise HTTPException(status_code=404, detail="ITEM_NOT_FOUND")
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
) -> dict:
    item = db.get(LibraryItem, item_id)
    if item is None:
        raise HTTPException(status_code=404, detail="ITEM_NOT_FOUND")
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
def recalc_item_refs(item_id: uuid.UUID, db: Session = Depends(get_db)) -> dict:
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
