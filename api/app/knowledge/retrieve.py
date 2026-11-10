"""Agent retrieve with biz-line corpus enforcement (design §4.1)."""

from __future__ import annotations

import uuid
from typing import List, Optional, Sequence, Tuple

from sqlalchemy import Select, or_, select
from sqlalchemy.orm import Session

from app.models.library import (
    ItemScope,
    ItemStatus,
    LibraryItem,
    PublicSpace,
    RetrievalLog,
    RetrievalMode,
)
from app.models.need import Need


class NoBizLine(Exception):
    code = "NO_BIZ_LINE"


class CrossKbDenied(Exception):
    code = "CROSS_KB_DENIED"


def resolve_biz_line_id(
    db: Session,
    *,
    need_id: Optional[str] = None,
    biz_line_id: Optional[uuid.UUID] = None,
) -> uuid.UUID:
    if biz_line_id is not None:
        return biz_line_id
    if not need_id:
        raise NoBizLine("need_id or biz_line_id required")
    need = db.get(Need, need_id)
    if need is None or need.biz_line_id is None:
        raise NoBizLine(f"need {need_id} has no biz_line")
    return need.biz_line_id


def effective_corpus_stmt(biz_line_id: uuid.UUID) -> Select:
    """Published items in need.biz_line ∪ public(design|general)."""
    return select(LibraryItem).where(
        LibraryItem.status == ItemStatus.published,
        or_(
            LibraryItem.biz_line_id == biz_line_id,
            (
                (LibraryItem.scope == ItemScope.public)
                & (
                    LibraryItem.public_space.in_(
                        [PublicSpace.design, PublicSpace.general]
                    )
                )
            ),
        ),
    )


def assert_hits_in_corpus(
    hits: Sequence[LibraryItem], biz_line_id: uuid.UUID
) -> None:
    for item in hits:
        in_biz = item.biz_line_id == biz_line_id
        in_public = item.scope == ItemScope.public and item.public_space in {
            PublicSpace.design,
            PublicSpace.general,
        }
        if not (in_biz or in_public):
            raise CrossKbDenied(
                f"hit {item.id} outside effective corpus for {biz_line_id}"
            )


def _keyword_filter(stmt: Select, query: str) -> Select:
    q = query.strip()
    if not q:
        return stmt
    like = f"%{q}%"
    return stmt.where(
        or_(
            LibraryItem.title.ilike(like),
            LibraryItem.snippet.ilike(like),
            LibraryItem.body_text.ilike(like),
        )
    )


def retrieve(
    db: Session,
    *,
    query: str,
    need_id: Optional[str] = None,
    biz_line_id: Optional[uuid.UUID] = None,
    top_k: int = 8,
    mode: RetrievalMode = RetrievalMode.keyword,
    actor_user_id: Optional[str] = None,
) -> Tuple[List[LibraryItem], uuid.UUID]:
    resolved = resolve_biz_line_id(db, need_id=need_id, biz_line_id=biz_line_id)
    stmt = effective_corpus_stmt(resolved)
    if mode in (RetrievalMode.keyword, RetrievalMode.paste):
        # paste: truncate long query then keyword match (P0 stub)
        q = query if mode == RetrievalMode.keyword else query[:200]
        stmt = _keyword_filter(stmt, q)
    stmt = stmt.order_by(LibraryItem.updated_at.desc()).limit(max(1, min(top_k, 50)))
    hits = list(db.scalars(stmt).all())
    assert_hits_in_corpus(hits, resolved)

    db.add(
        RetrievalLog(
            actor_user_id=actor_user_id,
            query=query,
            need_id=need_id,
            biz_line_id=resolved,
            effective_corpus_desc=f"public∪biz:{resolved}",
            hit_ids=[str(item.id) for item in hits],
            mode=mode,
        )
    )
    db.commit()
    return hits, resolved
