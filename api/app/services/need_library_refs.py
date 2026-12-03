"""List library items a need's source thread injected into chat.

Read-only: derived from ``RetrievalLog`` rows written by ``chunk_inject``.
"""

from __future__ import annotations

import uuid
from typing import Dict, List, Set

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.biz_line import BizLine
from app.models.library import LibraryChunk, LibraryItem, RetrievalLog
from app.models.need import Need
from app.models.thread import Thread
from app.schemas.need_library_refs import LibraryRefOut
from app.services.proto_service import NeedNotFound

# Must match ``chunk_inject.write_chunk_inject_log`` effective_corpus_desc prefix.
CHUNK_INJECT_PREFIX = "source=chunk_ids"


def _parse_chunk_ids(logs: List[RetrievalLog]) -> Set[uuid.UUID]:
    chunk_ids: Set[uuid.UUID] = set()
    for log in logs:
        for raw in log.hit_ids or []:
            try:
                chunk_ids.add(uuid.UUID(str(raw)))
            except ValueError:
                continue
    return chunk_ids


def list_library_refs(db: Session, need_id: str) -> List[LibraryRefOut]:
    if db.get(Need, need_id) is None:
        raise NeedNotFound
    thread = db.scalar(
        select(Thread)
        .where(Thread.need_id == need_id)
        .order_by(Thread.updated_at.desc())
        .limit(1)
    )
    if thread is None:
        return []

    logs = list(
        db.scalars(
            select(RetrievalLog)
            .where(
                RetrievalLog.thread_id == str(thread.id),
                RetrievalLog.effective_corpus_desc.startswith(CHUNK_INJECT_PREFIX),
            )
            .order_by(RetrievalLog.at.asc())
        ).all()
    )
    chunk_ids = _parse_chunk_ids(logs)
    if not chunk_ids:
        return []

    chunks = db.scalars(
        select(LibraryChunk).where(LibraryChunk.id.in_(chunk_ids))
    ).all()
    chunks_by_item: Dict[uuid.UUID, Set[uuid.UUID]] = {}
    for chunk in chunks:
        chunks_by_item.setdefault(chunk.library_item_id, set()).add(chunk.id)

    refs: List[LibraryRefOut] = []
    for item_id, hit_chunks in chunks_by_item.items():
        item = db.get(LibraryItem, item_id)
        if item is None:
            continue
        line = db.get(BizLine, item.biz_line_id) if item.biz_line_id else None
        refs.append(
            LibraryRefOut(
                library_item_id=item.id,
                title=item.title,
                biz_name=line.name if line else None,
                chunk_count=len(hit_chunks),
            )
        )
    refs.sort(key=lambda ref: (-ref.chunk_count, ref.title))
    return refs
