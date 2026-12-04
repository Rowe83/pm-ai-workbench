from __future__ import annotations

import uuid
from typing import Any, Dict, List, Optional, Tuple

from sqlalchemy import Select, func, or_, select
from sqlalchemy.orm import Session

from app.models.biz_line import BizLine
from app.models.library import (
    ItemScope,
    ItemStatus,
    ItemType,
    LibraryItem,
    PublicSpace,
)
from app.services.need_projection import (
    count_archived_needs,
    list_archived_need_projections,
)


def _base_published() -> Select:
    return select(LibraryItem).where(LibraryItem.status == ItemStatus.published)


def filter_items(
    db: Session,
    *,
    kb: str = "all",
    item_type: Optional[str] = None,
    q: Optional[str] = None,
) -> Select:
    stmt = _base_published()

    if kb == "all":
        pass
    elif kb == "design":
        stmt = stmt.where(
            LibraryItem.scope == ItemScope.public,
            LibraryItem.public_space == PublicSpace.design,
        )
    elif kb == "general":
        stmt = stmt.where(
            LibraryItem.scope == ItemScope.public,
            LibraryItem.public_space == PublicSpace.general,
        )
    elif kb == "need":
        # Real LibraryItem rows with public_space=need are rare; projections merge later.
        stmt = stmt.where(
            LibraryItem.scope == ItemScope.public,
            LibraryItem.public_space == PublicSpace.need,
        )
    else:
        biz = db.scalar(select(BizLine).where(BizLine.code == kb))
        if biz is None:
            stmt = stmt.where(LibraryItem.id == uuid.uuid4())  # empty
        else:
            stmt = stmt.where(LibraryItem.biz_line_id == biz.id)

    if item_type:
        stmt = stmt.where(LibraryItem.type == ItemType(item_type))

    query = (q or "").strip()
    if query:
        like = f"%{query}%"
        stmt = stmt.where(
            or_(
                LibraryItem.title.ilike(like),
                LibraryItem.snippet.ilike(like),
                LibraryItem.body_text.ilike(like),
            )
        )

    return stmt.order_by(LibraryItem.updated_at.desc())


def serialize_item(db: Session, item: LibraryItem, *, include_body: bool = False) -> dict:
    biz_code = None
    biz_name = None
    if item.biz_line_id:
        line = db.get(BizLine, item.biz_line_id)
        if line:
            biz_code = line.code
            biz_name = line.name
    return {
        "id": str(item.id),
        "kind": "item",
        "need_id": None,
        "biz_line_id": item.biz_line_id,
        "biz_code": biz_code,
        "biz_name": biz_name,
        "scope": item.scope.value if hasattr(item.scope, "value") else item.scope,
        "public_space": (
            item.public_space.value
            if item.public_space and hasattr(item.public_space, "value")
            else item.public_space
        ),
        "type": item.type.value if hasattr(item.type, "value") else item.type,
        "title": item.title,
        "source_kind": (
            item.source_kind.value if hasattr(item.source_kind, "value") else item.source_kind
        ),
        "source_uri": item.source_uri,
        "level": item.level.value if hasattr(item.level, "value") else item.level,
        "status": item.status.value if hasattr(item.status, "value") else item.status,
        "snippet": item.snippet,
        "keywords": list(item.keywords or []),
        "stale": item.stale,
        "stale_note": item.stale_note,
        "ref_count": item.ref_count,
        "created_at": item.created_at,
        "updated_at": item.updated_at,
        "body_text": item.body_text if include_body else None,
        "archived_at": None,
        "index_status": (
            item.index_status.value
            if hasattr(item.index_status, "value")
            else item.index_status
        ),
        "index_error": item.index_error,
        "indexed_at": item.indexed_at,
    }


def list_feed(
    db: Session,
    *,
    kb: str = "all",
    item_type: Optional[str] = None,
    q: Optional[str] = None,
    page: int = 1,
    page_size: int = 20,
) -> Tuple[List[Dict[str, Any]], int]:
    page = max(page, 1)
    page_size = min(max(page_size, 1), 100)

    items: List[Dict[str, Any]] = []
    if kb != "need":
        rows = db.scalars(filter_items(db, kb=kb, item_type=item_type, q=q)).all()
        items = [serialize_item(db, row) for row in rows]

    projections: List[Dict[str, Any]] = []
    if kb != "design":
        projections = list_archived_need_projections(
            db, kb=kb, item_type=item_type, q=q
        )

    # Prototype: current materials first, archived needs after (for all / biz).
    if kb == "need":
        merged = projections
    else:
        merged = items + projections

    total = len(merged)
    start = (page - 1) * page_size
    return merged[start : start + page_size], total


def build_nav(db: Session) -> dict:
    biz_rows = db.scalars(
        select(BizLine).order_by(BizLine.sort_order.asc(), BizLine.code.asc())
    ).all()
    biz = []
    for line in biz_rows:
        item_count = (
            db.scalar(
                select(func.count())
                .select_from(LibraryItem)
                .where(
                    LibraryItem.status == ItemStatus.published,
                    LibraryItem.biz_line_id == line.id,
                )
            )
            or 0
        )
        need_count = count_archived_needs(db, biz_line_id=line.id)
        biz.append(
            {
                "code": line.code,
                "name": line.name,
                "count": int(item_count) + int(need_count),
            }
        )

    design_count = (
        db.scalar(
            select(func.count())
            .select_from(LibraryItem)
            .where(
                LibraryItem.status == ItemStatus.published,
                LibraryItem.scope == ItemScope.public,
                LibraryItem.public_space == PublicSpace.design,
            )
        )
        or 0
    )
    general_count = (
        db.scalar(
            select(func.count())
            .select_from(LibraryItem)
            .where(
                LibraryItem.status == ItemStatus.published,
                LibraryItem.scope == ItemScope.public,
                LibraryItem.public_space == PublicSpace.general,
            )
        )
        or 0
    )
    need_count = count_archived_needs(db)
    item_all = (
        db.scalar(
            select(func.count())
            .select_from(LibraryItem)
            .where(LibraryItem.status == ItemStatus.published)
        )
        or 0
    )
    return {
        "all_count": int(item_all) + int(need_count),
        "biz": biz,
        "common": [
            {"code": "general", "name": "公共通用", "count": int(general_count)},
            {"code": "design", "name": "设计系统", "count": int(design_count)},
            {"code": "need", "name": "历史需求", "count": int(need_count)},
        ],
    }
