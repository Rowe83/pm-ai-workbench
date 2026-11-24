"""Load caller-selected library chunks into a Think turn.

No server-side retrieve: the request names chunk ids, we check they sit in the
thread corpus, format a bounded context block, and leave an audit log.
"""

from __future__ import annotations

import uuid
from typing import Any, Mapping, Optional, Sequence, Union

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.knowledge.retrieve import CrossKbDenied, NoBizLine, assert_hits_in_corpus
from app.models.biz_line import BizLine, BizLineStatus, UserBizLineGrant
from app.models.library import LibraryChunk, LibraryItem, RetrievalLog, RetrievalMode
from app.models.need import Need
from app.seed.biz_lines import DEV_USER_ID

PER_CHUNK_CONTENT_CAP = 2000
TOTAL_CONTEXT_CAP = 8000
DEFAULT_RETRIEVE_QUERY = "selected_chunks"
CONTEXT_HEADER = "## 参考资料"


class ChunkOutOfCorpus(Exception):
    code = "CHUNK_OUT_OF_CORPUS"


def first_biz_line_id(db: Session) -> Optional[uuid.UUID]:
    """First active biz line, same order and visibility as GET /biz-lines."""
    settings = get_settings()
    stmt = (
        select(BizLine)
        .where(BizLine.status == BizLineStatus.active)
        .order_by(BizLine.sort_order.asc(), BizLine.code.asc())
    )
    if not settings.dev_open_all_biz_lines:
        granted_ids = select(UserBizLineGrant.biz_line_id).where(
            UserBizLineGrant.user_id == DEV_USER_ID
        )
        stmt = stmt.where(BizLine.id.in_(granted_ids))
    row = db.scalars(stmt).first()
    if row is None:
        return None
    return row.id


def resolve_inject_biz_line_id(
    db: Session,
    *,
    need_id: Optional[str] = None,
    biz_line_id: Optional[uuid.UUID] = None,
) -> uuid.UUID:
    """Need biz when attached; else explicit drawer selection; else list first."""
    if need_id:
        need = db.get(Need, need_id)
        if need is None or need.biz_line_id is None:
            raise NoBizLine(f"need {need_id} has no biz_line")
        return need.biz_line_id
    if biz_line_id is not None:
        line = db.get(BizLine, biz_line_id)
        if line is None or line.status != BizLineStatus.active:
            raise NoBizLine(f"biz line {biz_line_id} unavailable")
        return biz_line_id
    resolved = first_biz_line_id(db)
    if resolved is None:
        raise NoBizLine("no biz line")
    return resolved


def _heading_label(heading_path: Any) -> str:
    if isinstance(heading_path, (list, tuple)):
        parts = [str(part).strip() for part in heading_path if str(part).strip()]
        if parts:
            return " > ".join(parts)
    return "—"


def _chunk_section(chunk: Mapping[str, Any]) -> str:
    title = str(chunk.get("title") or "").strip() or "—"
    content = str(chunk.get("content") or "")[:PER_CHUNK_CONTENT_CAP]
    path = _heading_label(chunk.get("heading_path"))
    return f"### {title}\n路径: {path}\n{content}"


def format_context_block(chunks: Sequence[Mapping[str, Any]]) -> str:
    """Header plus chunk sections, dropping trailing chunks past the total cap."""
    block = CONTEXT_HEADER
    for chunk in chunks:
        section = _chunk_section(chunk)
        candidate = f"{block}\n\n{section}"
        if len(candidate) > TOTAL_CONTEXT_CAP:
            break
        block = candidate
    return block


def load_context_block(
    db: Session,
    *,
    chunk_ids: Sequence[uuid.UUID],
    biz_line_id: uuid.UUID,
) -> str:
    """Load chunks in request order. Missing or cross-corpus ids raise."""
    ordered_ids = list(chunk_ids)
    if not ordered_ids:
        raise ChunkOutOfCorpus("chunk_ids is empty")

    rows = list(
        db.scalars(
            select(LibraryChunk).where(LibraryChunk.id.in_(ordered_ids))
        ).all()
    )
    by_id = {row.id: row for row in rows}
    ordered: list[LibraryChunk] = []
    for chunk_id in ordered_ids:
        chunk = by_id.get(chunk_id)
        if chunk is None:
            raise ChunkOutOfCorpus(str(chunk_id))
        ordered.append(chunk)

    items: list[LibraryItem] = []
    payloads: list[dict[str, Any]] = []
    for chunk in ordered:
        item = db.get(LibraryItem, chunk.library_item_id)
        if item is None:
            raise ChunkOutOfCorpus(str(chunk.id))
        items.append(item)
        metadata = chunk.metadata_ if isinstance(chunk.metadata_, dict) else {}
        payloads.append(
            {
                "title": item.title,
                "heading_path": metadata.get("heading_path"),
                "content": chunk.content or "",
            }
        )
    try:
        assert_hits_in_corpus(items, biz_line_id, include_public=True)
    except CrossKbDenied as exc:
        raise ChunkOutOfCorpus(str(exc)) from exc
    return format_context_block(payloads)


def write_chunk_inject_log(
    db: Session,
    *,
    query: Optional[str],
    need_id: Optional[str],
    thread_id: Union[uuid.UUID, str],
    biz_line_id: uuid.UUID,
    chunk_ids: Sequence[uuid.UUID],
) -> None:
    """Stage a RetrievalLog. The caller commits with the user message."""
    text = (query or "").strip()
    db.add(
        RetrievalLog(
            query=text or DEFAULT_RETRIEVE_QUERY,
            need_id=need_id,
            thread_id=str(thread_id),
            biz_line_id=biz_line_id,
            effective_corpus_desc=f"source=chunk_ids;biz={biz_line_id}",
            hit_ids=[str(chunk_id) for chunk_id in chunk_ids],
            mode=RetrievalMode.keyword,
        )
    )
