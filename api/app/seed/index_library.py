from __future__ import annotations

import logging

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.agents.gateway import get_ai_gateway
from app.knowledge.indexing import reindex_library_item
from app.models.library import (
    IndexStatus,
    ItemScope,
    ItemStatus,
    LibraryItem,
    PublicSpace,
)

logger = logging.getLogger(__name__)


def backfill_library_index(db: Session) -> int:
    """Reindex published non-ready items; skip Need projections. Returns ready successes."""
    gateway = get_ai_gateway()
    candidates = list(
        db.scalars(
            select(LibraryItem).where(
                LibraryItem.status == ItemStatus.published,
                LibraryItem.index_status != IndexStatus.ready,
            )
        ).all()
    )
    success = 0
    for item in candidates:
        if item.scope == ItemScope.public and item.public_space == PublicSpace.need:
            continue
        item_id = item.id
        try:
            updated = reindex_library_item(
                db, item_id, embed_fn=gateway.embed
            )
            if updated.index_status == IndexStatus.ready:
                success += 1
        except Exception:
            logger.exception("backfill failed for item %s", item_id)
            try:
                db.rollback()
                row = db.get(LibraryItem, item_id)
                if row is not None:
                    row.index_status = IndexStatus.failed
                    db.commit()
            except Exception:
                db.rollback()
    return success
