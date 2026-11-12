from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.knowledge.indexing import count_chunks, reindex_library_item
from app.models.biz_line import BizLine
from app.models.library import (
    IndexStatus,
    ItemScope,
    ItemStatus,
    ItemType,
    LibraryItem,
    PublicSpace,
    SensitivityLevel,
    SourceKind,
)
from app.seed.index_library import backfill_library_index


def _biz_item(db: Session) -> LibraryItem:
    biz = db.scalars(select(BizLine)).first()
    assert biz is not None
    item = LibraryItem(
        biz_line_id=biz.id,
        scope=ItemScope.biz,
        public_space=None,
        type=ItemType.clause,
        title="backfill-biz-unique",
        source_kind=SourceKind.upload,
        level=SensitivityLevel.L1,
        status=ItemStatus.published,
        snippet="验证码频控测试正文",
        body_text="验证码频控测试正文",
        index_status=IndexStatus.pending,
        created_by="test",
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    return item


def test_backfill_indexes_pending_published(db_session: Session) -> None:
    item = _biz_item(db_session)
    assert count_chunks(db_session, item.id) == 0
    n = backfill_library_index(db_session)
    assert n >= 1
    db_session.refresh(item)
    assert item.index_status == IndexStatus.ready
    assert count_chunks(db_session, item.id) >= 1


def test_backfill_skips_need_projection(db_session: Session) -> None:
    item = LibraryItem(
        biz_line_id=None,
        scope=ItemScope.public,
        public_space=PublicSpace.need,
        type=ItemType.decision,
        title="backfill-need-unique",
        source_kind=SourceKind.system,
        level=SensitivityLevel.L1,
        status=ItemStatus.published,
        snippet="历史需求投影不应建索引",
        body_text="历史需求投影不应建索引",
        index_status=IndexStatus.pending,
        created_by="test",
    )
    db_session.add(item)
    db_session.commit()
    db_session.refresh(item)

    backfill_library_index(db_session)
    db_session.refresh(item)
    assert count_chunks(db_session, item.id) == 0
    assert item.index_status == IndexStatus.pending


def test_backfill_skips_ready(db_session: Session) -> None:
    item = _biz_item(db_session)
    reindex_library_item(db_session, item.id)
    db_session.refresh(item)
    before = count_chunks(db_session, item.id)
    assert item.index_status == IndexStatus.ready
    assert before >= 1

    n = backfill_library_index(db_session)
    # May be >0 if other seed rows were pending; this item must not gain chunks
    db_session.refresh(item)
    assert count_chunks(db_session, item.id) == before

    n2 = backfill_library_index(db_session)
    assert n2 == 0
    assert count_chunks(db_session, item.id) == before
