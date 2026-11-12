"""Agent retrieve with biz-line corpus enforcement (design §4.1)."""

from __future__ import annotations

import math
import uuid
from typing import Any, Dict, List, Optional, Sequence, Tuple

from sqlalchemy import Select, or_, select
from sqlalchemy.orm import Session

from app.agents.gateway import AiGatewayError, get_ai_gateway
from app.knowledge.rrf import reciprocal_rank_fusion
from app.knowledge.text import has_lexical_overlap, lexical_overlap_ratio
from app.models.library import (
    IndexStatus,
    ItemScope,
    ItemStatus,
    LibraryChunk,
    LibraryItem,
    PublicSpace,
    RetrievalLog,
    RetrievalMode,
)
from app.models.need import Need

CANDIDATE_LIMIT = 20
CHUNK_SNIPPET_LEN = 240
MIN_LEXICAL_OVERLAP = 0.0  # any bigram/token overlap; ratio used for ranking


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


def effective_corpus_stmt(
    biz_line_id: uuid.UUID, *, include_public: bool = True
) -> Select:
    """Published items in need.biz_line, optionally ∪ public(design|general)."""
    if not include_public:
        return select(LibraryItem).where(
            LibraryItem.status == ItemStatus.published,
            LibraryItem.biz_line_id == biz_line_id,
        )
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
    hits: Sequence[LibraryItem],
    biz_line_id: uuid.UUID,
    *,
    include_public: bool = True,
) -> None:
    for item in hits:
        in_biz = item.biz_line_id == biz_line_id
        in_public = (
            include_public
            and item.scope == ItemScope.public
            and item.public_space
            in {
                PublicSpace.design,
                PublicSpace.general,
            }
        )
        if not (in_biz or in_public):
            raise CrossKbDenied(
                f"hit {item.id} outside effective corpus for {biz_line_id}"
            )


def _enum_value(value: Any) -> Any:
    return value.value if hasattr(value, "value") else value


def _cosine(left: Sequence[float], right: Sequence[float]) -> float:
    if not left or not right or len(left) != len(right):
        return 0.0
    dot = sum(a * b for a, b in zip(left, right))
    norm_left = math.sqrt(sum(a * a for a in left))
    norm_right = math.sqrt(sum(b * b for b in right))
    if norm_left == 0.0 or norm_right == 0.0:
        return 0.0
    return dot / (norm_left * norm_right)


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


def _hit_from_item(
    item: LibraryItem,
    *,
    chunk: Optional[LibraryChunk] = None,
    score: Optional[float] = None,
) -> Dict[str, Any]:
    heading_path = None
    chunk_content = None
    chunk_id = None
    if chunk is not None:
        chunk_id = chunk.id
        chunk_content = (chunk.content or "")[:CHUNK_SNIPPET_LEN]
        metadata = chunk.metadata_ or {}
        path = metadata.get("heading_path")
        if isinstance(path, list):
            heading_path = path
    return {
        "id": item.id,
        "title": item.title,
        "snippet": item.snippet,
        "level": _enum_value(item.level),
        "biz_line_id": item.biz_line_id,
        "scope": _enum_value(item.scope),
        "type": _enum_value(item.type),
        "chunk_id": chunk_id,
        "chunk_content": chunk_content,
        "heading_path": heading_path,
        "score": score,
    }


def _corpus_item_ids(
    db: Session, biz_line_id: uuid.UUID, *, include_public: bool = True
) -> List[uuid.UUID]:
    items = list(
        db.scalars(
            effective_corpus_stmt(biz_line_id, include_public=include_public)
        ).all()
    )
    return [item.id for item in items]


def _corpus_chunks(
    db: Session, corpus_ids: Sequence[uuid.UUID]
) -> List[LibraryChunk]:
    if not corpus_ids:
        return []
    return list(
        db.scalars(
            select(LibraryChunk)
            .join(LibraryItem, LibraryItem.id == LibraryChunk.library_item_id)
            .where(
                LibraryChunk.library_item_id.in_(list(corpus_ids)),
                LibraryItem.index_status == IndexStatus.ready,
            )
        ).all()
    )


def _keyword_chunk_ranks(
    chunks: Sequence[LibraryChunk], query: str
) -> List[str]:
    q = query.strip()
    if not q:
        return []
    scored = [
        (chunk, lexical_overlap_ratio(q, chunk.content or ""))
        for chunk in chunks
    ]
    matched = [
        (chunk, score) for chunk, score in scored if score > MIN_LEXICAL_OVERLAP
    ]
    matched.sort(
        key=lambda pair: (-pair[1], -len(pair[0].content or ""), str(pair[0].id))
    )
    return [str(chunk.id) for chunk, _score in matched]


def _hit_has_lexical_overlap(query: str, hit: Dict[str, Any]) -> bool:
    haystack = " ".join(
        part
        for part in (
            hit.get("chunk_content"),
            hit.get("title"),
            hit.get("snippet"),
        )
        if part
    )
    return has_lexical_overlap(query, haystack)


def _vector_chunk_ranks(
    chunks: Sequence[LibraryChunk], query_vec: Sequence[float]
) -> List[str]:
    scored = [
        (chunk, _cosine(query_vec, chunk.embedding or []))
        for chunk in chunks
        if chunk.embedding
    ]
    scored.sort(key=lambda pair: (-pair[1], str(pair[0].id)))
    return [str(chunk.id) for chunk, score in scored if score > 0]


def _dedupe_item_hits(
    ordered_chunk_ids: Sequence[str],
    chunk_by_id: Dict[str, LibraryChunk],
    item_by_id: Dict[uuid.UUID, LibraryItem],
    *,
    top_k: int,
    score_by_chunk: Optional[Dict[str, float]] = None,
) -> List[Dict[str, Any]]:
    hits: List[Dict[str, Any]] = []
    seen_items: set[uuid.UUID] = set()
    for chunk_id in ordered_chunk_ids:
        chunk = chunk_by_id.get(chunk_id)
        if chunk is None:
            continue
        item = item_by_id.get(chunk.library_item_id)
        if item is None or item.id in seen_items:
            continue
        seen_items.add(item.id)
        score = None
        if score_by_chunk is not None:
            score = score_by_chunk.get(chunk_id)
        hits.append(_hit_from_item(item, chunk=chunk, score=score))
        if len(hits) >= top_k:
            break
    return hits


def _retrieve_keyword_or_paste(
    db: Session,
    *,
    query: str,
    resolved: uuid.UUID,
    top_k: int,
    mode: RetrievalMode,
    include_public: bool = True,
) -> List[Dict[str, Any]]:
    q = query if mode == RetrievalMode.keyword else query[:200]
    corpus_ids = _corpus_item_ids(
        db, resolved, include_public=include_public
    )
    chunks = _corpus_chunks(db, corpus_ids)
    if chunks:
        ranked = _keyword_chunk_ranks(chunks, q)
        if ranked:
            chunk_by_id = {str(chunk.id): chunk for chunk in chunks}
            items = list(
                db.scalars(
                    select(LibraryItem).where(LibraryItem.id.in_(corpus_ids))
                ).all()
            )
            item_by_id = {item.id: item for item in items}
            return _dedupe_item_hits(
                ranked, chunk_by_id, item_by_id, top_k=top_k
            )

    stmt = _keyword_filter(
        effective_corpus_stmt(resolved, include_public=include_public), q
    )
    stmt = stmt.order_by(LibraryItem.updated_at.desc()).limit(
        max(1, min(top_k, 50))
    )
    items = list(db.scalars(stmt).all())
    return [_hit_from_item(item) for item in items]


def _retrieve_hybrid(
    db: Session,
    *,
    query: str,
    resolved: uuid.UUID,
    top_k: int,
    include_public: bool = True,
) -> Tuple[List[Dict[str, Any]], Optional[str]]:
    degraded: Optional[str] = None
    corpus_ids = _corpus_item_ids(
        db, resolved, include_public=include_public
    )
    chunks = _corpus_chunks(db, corpus_ids)
    items = list(
        db.scalars(select(LibraryItem).where(LibraryItem.id.in_(corpus_ids))).all()
    )
    item_by_id = {item.id: item for item in items}
    chunk_by_id = {str(chunk.id): chunk for chunk in chunks}

    keyword_ranks = _keyword_chunk_ranks(chunks, query)
    vector_ranks: List[str] = []
    gateway = get_ai_gateway()
    try:
        query_vecs = gateway.embed([query])
        if query_vecs:
            vector_ranks = _vector_chunk_ranks(chunks, query_vecs[0])
    except AiGatewayError:
        degraded = "embed"

    rank_lists = [ranks for ranks in (keyword_ranks, vector_ranks) if ranks]
    if not rank_lists:
        # No chunk hits — fall back to item keyword search.
        hits = _retrieve_keyword_or_paste(
            db,
            query=query,
            resolved=resolved,
            top_k=top_k,
            mode=RetrievalMode.keyword,
            include_public=include_public,
        )
        return hits, degraded or ("embed" if not chunks else degraded)

    fused = reciprocal_rank_fusion(rank_lists)[:CANDIDATE_LIMIT]
    documents = [
        chunk_by_id[chunk_id].content
        for chunk_id in fused
        if chunk_id in chunk_by_id
    ]
    ordered_ids = fused
    score_by_chunk: Dict[str, float] = {
        chunk_id: 1.0 / (index + 1) for index, chunk_id in enumerate(fused)
    }

    try:
        reranked = gateway.rerank(query, documents)
        ordered_ids = []
        score_by_chunk = {}
        for row in reranked:
            index = int(row["index"])
            if index < 0 or index >= len(fused):
                continue
            chunk_id = fused[index]
            ordered_ids.append(chunk_id)
            score_by_chunk[chunk_id] = float(row.get("score", 0.0))
        for chunk_id in fused:
            if chunk_id not in ordered_ids:
                ordered_ids.append(chunk_id)
    except AiGatewayError:
        degraded = degraded or "rerank"

    # Prefer candidates with lexical overlap before hard-filtering.
    lexically_ok = [
        chunk_id
        for chunk_id in ordered_ids
        if chunk_id in chunk_by_id
        and has_lexical_overlap(query, chunk_by_id[chunk_id].content or "")
    ]
    if lexically_ok:
        ordered_ids = lexically_ok + [
            chunk_id for chunk_id in ordered_ids if chunk_id not in lexically_ok
        ]

    hits = _dedupe_item_hits(
        ordered_ids,
        chunk_by_id,
        item_by_id,
        top_k=max(top_k * 2, top_k),
        score_by_chunk=score_by_chunk,
    )
    hits = [hit for hit in hits if _hit_has_lexical_overlap(query, hit)][
        :top_k
    ]
    if not hits:
        # Vector-only false positives dropped — try keyword/item fallback.
        hits = _retrieve_keyword_or_paste(
            db,
            query=query,
            resolved=resolved,
            top_k=top_k,
            mode=RetrievalMode.keyword,
            include_public=include_public,
        )
        hits = [hit for hit in hits if _hit_has_lexical_overlap(query, hit)]
    return hits, degraded


def retrieve(
    db: Session,
    *,
    query: str,
    need_id: Optional[str] = None,
    biz_line_id: Optional[uuid.UUID] = None,
    top_k: int = 8,
    mode: RetrievalMode = RetrievalMode.hybrid,
    actor_user_id: Optional[str] = None,
    include_public: bool = True,
) -> Tuple[List[Dict[str, Any]], uuid.UUID, RetrievalMode, Optional[str]]:
    resolved = resolve_biz_line_id(db, need_id=need_id, biz_line_id=biz_line_id)
    limit = max(1, min(top_k, 50))
    degraded: Optional[str] = None

    if mode == RetrievalMode.hybrid:
        hits, degraded = _retrieve_hybrid(
            db,
            query=query,
            resolved=resolved,
            top_k=limit,
            include_public=include_public,
        )
    elif mode in (RetrievalMode.keyword, RetrievalMode.paste):
        hits = _retrieve_keyword_or_paste(
            db,
            query=query,
            resolved=resolved,
            top_k=limit,
            mode=mode,
            include_public=include_public,
        )
    elif mode == RetrievalMode.vector:
        hits, degraded = _retrieve_hybrid(
            db,
            query=query,
            resolved=resolved,
            top_k=limit,
            include_public=include_public,
        )
        # Vector-only: drop pure keyword-only fallback markers by re-running
        # hybrid path is acceptable for P0; degraded embed still keyword.
    else:
        hits = _retrieve_keyword_or_paste(
            db,
            query=query,
            resolved=resolved,
            top_k=limit,
            mode=RetrievalMode.keyword,
            include_public=include_public,
        )

    items = []
    for hit in hits:
        item = db.get(LibraryItem, hit["id"])
        if item is not None:
            items.append(item)
    assert_hits_in_corpus(items, resolved, include_public=include_public)

    corpus_desc = (
        f"biz:{resolved}"
        if not include_public
        else f"public∪biz:{resolved}"
    )
    db.add(
        RetrievalLog(
            actor_user_id=actor_user_id,
            query=query,
            need_id=need_id,
            biz_line_id=resolved,
            effective_corpus_desc=corpus_desc,
            hit_ids=[str(hit["id"]) for hit in hits],
            mode=mode,
        )
    )
    db.commit()
    return hits, resolved, mode, degraded
