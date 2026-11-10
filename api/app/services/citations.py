from __future__ import annotations

import uuid
from typing import List

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.library import Citation, LibraryItem


def list_citations(db: Session, item_id: uuid.UUID) -> List[Citation]:
    return list(
        db.scalars(
            select(Citation)
            .where(Citation.library_item_id == item_id)
            .order_by(Citation.created_at.desc())
        ).all()
    )


def recalc_refs(db: Session, item_id: uuid.UUID) -> LibraryItem:
    item = db.get(LibraryItem, item_id)
    if item is None:
        raise KeyError("ITEM_NOT_FOUND")
    count = (
        db.scalar(
            select(func.count())
            .select_from(Citation)
            .where(Citation.library_item_id == item_id)
        )
        or 0
    )
    item.ref_count = int(count)
    db.commit()
    db.refresh(item)
    return item


def add_citation(
    db: Session,
    *,
    item_id: uuid.UUID,
    consumer_type: str,
    consumer_id: str,
) -> Citation:
    from app.models.library import ConsumerType

    citation = Citation(
        library_item_id=item_id,
        consumer_type=ConsumerType(consumer_type),
        consumer_id=consumer_id,
    )
    db.add(citation)
    db.flush()
    recalc_refs(db, item_id)
    db.refresh(citation)
    return citation
