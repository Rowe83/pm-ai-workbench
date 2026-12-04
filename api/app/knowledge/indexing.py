from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Callable, List, Optional, Sequence

from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app.agents.gateway import get_ai_gateway
from app.config import get_settings
from app.knowledge.chunking import chunk_markdown
from app.models.library import IndexStatus, LibraryChunk, LibraryItem

EmbedFn = Callable[[Sequence[str]], List[List[float]]]


def zero_embed_fn(texts: Sequence[str]) -> List[List[float]]:
    dim = get_settings().pm_ai_embed_dim
    return [[0.0] * dim for _ in texts]


def default_embed_fn(texts: Sequence[str]) -> List[List[float]]:
    return get_ai_gateway().embed(list(texts))


def reindex_library_item(
    db: Session,
    item_id: uuid.UUID,
    *,
    embed_fn: Optional[EmbedFn] = None,
) -> LibraryItem:
    item = db.get(LibraryItem, item_id)
    if item is None:
        raise KeyError(item_id)

    embed = embed_fn or default_embed_fn
    item.index_status = IndexStatus.indexing
    item.index_error = None
    db.flush()

    try:
        db.execute(
            delete(LibraryChunk).where(LibraryChunk.library_item_id == item.id)
        )
        source = (item.body_text or item.snippet or "").strip()
        if not source:
            item.index_status = IndexStatus.ready
            item.indexed_at = datetime.now(timezone.utc)
            db.commit()
            db.refresh(item)
            return item

        parts = chunk_markdown(source)
        if not parts:
            item.index_status = IndexStatus.ready
            item.indexed_at = datetime.now(timezone.utc)
            db.commit()
            db.refresh(item)
            return item

        vectors = embed([part["content"] for part in parts])
        if len(vectors) != len(parts):
            raise ValueError("EMBED_VECTOR_COUNT_MISMATCH")

        for index, (part, vector) in enumerate(zip(parts, vectors)):
            heading = part.get("heading_path") or []
            body = part["content"]
            if heading:
                prefix = " / ".join(str(piece) for piece in heading if piece)
                content = f"{prefix}\n{body}" if prefix else body
            else:
                content = body
            token_estimate = max(1, len(content) // 4) if content else 1
            db.add(
                LibraryChunk(
                    library_item_id=item.id,
                    chunk_index=index,
                    content=content,
                    token_estimate=token_estimate,
                    metadata_={"heading_path": part["heading_path"]},
                    embedding=list(vector),
                )
            )

        item.index_status = IndexStatus.ready
        item.index_error = None
        item.indexed_at = datetime.now(timezone.utc)
        db.commit()
        db.refresh(item)
        return item
    except Exception as exc:
        db.rollback()
        item = db.get(LibraryItem, item_id)
        if item is None:
            raise
        item.index_status = IndexStatus.failed
        item.index_error = str(exc)[:2000]
        db.commit()
        db.refresh(item)
        return item


def count_chunks(db: Session, item_id: uuid.UUID) -> int:
    return int(
        db.scalar(
            select(func.count())
            .select_from(LibraryChunk)
            .where(LibraryChunk.library_item_id == item_id)
        )
        or 0
    )
