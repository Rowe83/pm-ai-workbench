from sqlalchemy import func, select

from app.knowledge.indexing import reindex_library_item
from app.models.library import LibraryChunk, LibraryItem


def test_reindex_replaces_chunks(db_session):
    item = db_session.scalars(
        select(LibraryItem).where(LibraryItem.title.ilike("%短信%"))
    ).first()
    assert item is not None
    item.body_text = "# 短信\n\n单号码频控 10 次/日。\n\n## 超限\n\n返回 429。"
    db_session.commit()

    def fake_embed(texts):
        return [[float(i + 1)] + [0.0] * 7 for i, _ in enumerate(texts)]

    reindex_library_item(db_session, item.id, embed_fn=fake_embed)
    db_session.refresh(item)
    assert item.index_status.value == "ready"
    count = db_session.scalar(
        select(func.count())
        .select_from(LibraryChunk)
        .where(LibraryChunk.library_item_id == item.id)
    )
    assert count >= 1

    item.body_text = "仅一段。"
    db_session.commit()
    reindex_library_item(db_session, item.id, embed_fn=fake_embed)
    count2 = db_session.scalar(
        select(func.count())
        .select_from(LibraryChunk)
        .where(LibraryChunk.library_item_id == item.id)
    )
    assert count2 == 1
