from sqlalchemy import select

from app.models.library import IndexStatus, LibraryChunk, LibraryItem


def test_library_item_has_index_status(db_session):
    item = db_session.scalars(select(LibraryItem).limit(1)).first()
    assert item is not None
    assert item.index_status in {
        IndexStatus.pending,
        IndexStatus.indexing,
        IndexStatus.ready,
        IndexStatus.failed,
    }


def test_can_insert_chunk_with_embedding(db_session):
    item = db_session.scalars(select(LibraryItem).limit(1)).first()
    chunk = LibraryChunk(
        library_item_id=item.id,
        chunk_index=0,
        content="验证码频控 10 次/日",
        token_estimate=8,
        metadata_={"heading_path": ["短信"]},
        embedding=[0.0] * 8,  # short vector OK in unit test; prod dim from settings
    )
    db_session.add(chunk)
    db_session.commit()
    rows = list(
        db_session.scalars(
            select(LibraryChunk).where(LibraryChunk.library_item_id == item.id)
        )
    )
    assert len(rows) == 1
    assert rows[0].content.startswith("验证码")
