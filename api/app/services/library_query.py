from __future__ import annotations

import uuid
from typing import Optional, Sequence, Tuple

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
    elif kb == "need":
        # Need projections arrive in K.4; empty published set for now.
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


def paginate(
    db: Session, stmt: Select, *, page: int, page_size: int
) -> Tuple[Sequence[LibraryItem], int]:
    page = max(page, 1)
    page_size = min(max(page_size, 1), 100)
    total = db.scalar(select(func.count()).select_from(stmt.order_by(None).subquery())) or 0
    rows = db.scalars(stmt.offset((page - 1) * page_size).limit(page_size)).all()
    return rows, total


def build_nav(db: Session) -> dict:
    biz_rows = db.scalars(
        select(BizLine).order_by(BizLine.sort_order.asc(), BizLine.code.asc())
    ).all()
    biz = []
    for line in biz_rows:
        count = (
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
        biz.append({"code": line.code, "name": line.name, "count": count})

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
    need_count = (
        db.scalar(
            select(func.count())
            .select_from(LibraryItem)
            .where(
                LibraryItem.status == ItemStatus.published,
                LibraryItem.scope == ItemScope.public,
                LibraryItem.public_space == PublicSpace.need,
            )
        )
        or 0
    )
    all_count = (
        db.scalar(
            select(func.count())
            .select_from(LibraryItem)
            .where(LibraryItem.status == ItemStatus.published)
        )
        or 0
    )
    return {
        "all_count": all_count,
        "biz": biz,
        "common": [
            {"code": "design", "name": "设计系统", "count": design_count},
            {"code": "need", "name": "历史需求", "count": need_count},
        ],
    }


def serialize_item(db: Session, item: LibraryItem, *, include_body: bool = False) -> dict:
    biz_code = None
    biz_name = None
    if item.biz_line_id:
        line = db.get(BizLine, item.biz_line_id)
        if line:
            biz_code = line.code
            biz_name = line.name
    payload = {
        "id": item.id,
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
        "stale": item.stale,
        "stale_note": item.stale_note,
        "ref_count": item.ref_count,
        "created_at": item.created_at,
        "updated_at": item.updated_at,
        "body_text": item.body_text if include_body else None,
    }
    return payload
