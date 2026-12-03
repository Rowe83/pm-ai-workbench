from __future__ import annotations

import uuid

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.agents import gateway as gateway_mod
from app.config import get_settings
from app.models.biz_line import BizLine
from app.models.decision import Decision
from app.models.library import (
    ItemScope,
    ItemStatus,
    ItemType,
    LibraryChunk,
    LibraryItem,
    RetrievalLog,
    RetrievalMode,
    SensitivityLevel,
    SourceKind,
)
from app.models.need import Need
from app.models.need_message import NeedMessage
from app.models.proto import Proto
from app.models.thread import Thread, ThreadStatus


@pytest.fixture(autouse=True)
def _force_stub_gateway(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("PM_AI_GATEWAY_MODE", "stub")
    get_settings.cache_clear()
    gateway_mod.get_ai_gateway.cache_clear()
    yield
    get_settings.cache_clear()
    gateway_mod.get_ai_gateway.cache_clear()


def _create_thread(client: TestClient, title: str = "退款流程?") -> str:
    return client.post("/api/v1/threads", json={"title": title}).json()["id"]


def _attach(client: TestClient, thread_id: str, title: str = "退款") -> str:
    client.patch(f"/api/v1/threads/{thread_id}", json={"picked": ["点A"]})
    return client.post(
        f"/api/v1/threads/{thread_id}/attach-need",
        json={"title": title, "biz_code": "main_app"},
    ).json()["need_id"]


def test_list_needs_includes_source_thread(client: TestClient) -> None:
    thread_id = _create_thread(client)
    need_id = _attach(client, thread_id)
    res = client.get("/api/v1/needs")
    assert res.status_code == 200
    item = next(i for i in res.json()["items"] if i["id"] == need_id)
    assert item["source_thread_id"] == thread_id
    assert "退款" in (item["source_thread_title"] or "")


def test_delete_need_cascades_and_unbinds_thread(
    client: TestClient, db_session: Session
) -> None:
    thread_id = _create_thread(client)
    need_id = _attach(client, thread_id)
    assert (
        client.post(f"/api/v1/needs/{need_id}/proto/generate").status_code == 200
    )
    assert (
        client.post(
            f"/api/v1/needs/{need_id}/messages", json={"content": "验证码改四位"}
        ).status_code
        == 200
    )
    assert db_session.scalars(
        select(Proto).where(Proto.need_id == need_id)
    ).all()
    assert db_session.scalars(
        select(NeedMessage).where(NeedMessage.need_id == need_id)
    ).all()
    assert db_session.scalars(
        select(Decision).where(Decision.need_id == need_id)
    ).all()

    res = client.delete(f"/api/v1/needs/{need_id}")
    assert res.status_code == 204
    assert res.content == b""

    assert client.get(f"/api/v1/needs/{need_id}").status_code == 404
    assert client.get(f"/api/v1/needs/{need_id}/proto").status_code == 404
    db_session.expire_all()
    assert db_session.get(Need, need_id) is None
    for model in (Proto, NeedMessage, Decision):
        rows = db_session.scalars(
            select(model).where(model.need_id == need_id)
        ).all()
        assert rows == []

    thread = client.get(f"/api/v1/threads/{thread_id}")
    assert thread.status_code == 200
    body = thread.json()
    assert body["need_id"] is None
    assert body["status"] == ThreadStatus.open.value
    assert db_session.get(Thread, uuid.UUID(thread_id)) is not None


def test_delete_need_missing_returns_404(client: TestClient) -> None:
    res = client.delete("/api/v1/needs/n_missing")
    assert res.status_code == 404
    assert res.json() == {"detail": "NEED_NOT_FOUND"}


def test_delete_thread_rejects_when_attached(client: TestClient) -> None:
    thread_id = _create_thread(client)
    need_id = _attach(client, thread_id)
    res = client.delete(f"/api/v1/threads/{thread_id}")
    assert res.status_code == 409
    assert res.json() == {"detail": "THREAD_ATTACHED"}
    assert client.get(f"/api/v1/threads/{thread_id}").status_code == 200
    assert client.get(f"/api/v1/needs/{need_id}").status_code == 200


def test_delete_unattached_thread_ok(client: TestClient) -> None:
    thread_id = _create_thread(client, "孤儿线程")
    res = client.delete(f"/api/v1/threads/{thread_id}")
    assert res.status_code == 204
    assert client.get(f"/api/v1/threads/{thread_id}").status_code == 404


def test_delete_thread_missing_returns_404(client: TestClient) -> None:
    res = client.delete("/api/v1/threads/00000000-0000-0000-0000-000000000000")
    assert res.status_code == 404
    assert res.json() == {"detail": "THREAD_NOT_FOUND"}


def _make_item_with_chunks(
    db: Session, title: str, chunk_count: int = 2, with_biz: bool = True
) -> tuple[LibraryItem, list[LibraryChunk]]:
    biz = db.scalars(select(BizLine).where(BizLine.code == "main_app")).first()
    assert biz is not None
    item = LibraryItem(
        biz_line_id=biz.id if with_biz else None,
        scope=ItemScope.biz if with_biz else ItemScope.public,
        type=ItemType.clause,
        title=title,
        source_kind=SourceKind.upload,
        level=SensitivityLevel.L1,
        status=ItemStatus.published,
        snippet="s",
        body_text="s",
        created_by="test",
    )
    db.add(item)
    db.flush()
    chunks = [
        LibraryChunk(library_item_id=item.id, chunk_index=i, content=f"c{i}")
        for i in range(chunk_count)
    ]
    db.add_all(chunks)
    db.commit()
    return item, chunks


def _add_log(
    db: Session,
    thread_id: str,
    chunk_ids: list[uuid.UUID],
    desc: str = "source=chunk_ids;biz=x",
) -> None:
    db.add(
        RetrievalLog(
            query="q",
            thread_id=thread_id,
            effective_corpus_desc=desc,
            hit_ids=[str(c) for c in chunk_ids],
            mode=RetrievalMode.keyword,
        )
    )
    db.commit()


def test_library_refs_lists_injected_items_deduped(
    client: TestClient, db_session: Session
) -> None:
    thread_id = _create_thread(client)
    need_id = _attach(client, thread_id)
    item_a, chunks_a = _make_item_with_chunks(db_session, "条款A", 3)
    item_b, chunks_b = _make_item_with_chunks(db_session, "公共B", 1, with_biz=False)
    _add_log(db_session, thread_id, [chunks_a[0].id, chunks_a[1].id])
    _add_log(db_session, thread_id, [chunks_a[1].id, chunks_b[0].id])

    res = client.get(f"/api/v1/needs/{need_id}/library-refs")
    assert res.status_code == 200
    body = res.json()
    assert body["total"] == 2
    by_id = {row["library_item_id"]: row for row in body["items"]}
    assert by_id[str(item_a.id)] == {
        "library_item_id": str(item_a.id),
        "title": "条款A",
        "biz_name": by_id[str(item_a.id)]["biz_name"],
        "chunk_count": 2,
    }
    assert by_id[str(item_a.id)]["biz_name"]
    assert by_id[str(item_b.id)]["biz_name"] is None
    assert by_id[str(item_b.id)]["chunk_count"] == 1


def test_library_refs_excludes_non_chunk_ids_and_other_threads(
    client: TestClient, db_session: Session
) -> None:
    thread_id = _create_thread(client)
    need_id = _attach(client, thread_id)
    other_thread_id = _create_thread(client, "另一个")
    item, chunks = _make_item_with_chunks(db_session, "条款C", 1)
    _add_log(db_session, thread_id, [chunks[0].id], desc="source=retrieve;biz=x")
    _add_log(db_session, thread_id, [chunks[0].id], desc="")
    _add_log(db_session, other_thread_id, [chunks[0].id])

    res = client.get(f"/api/v1/needs/{need_id}/library-refs")
    assert res.status_code == 200
    assert res.json() == {"items": [], "total": 0}


def test_library_refs_skips_deleted_chunk_and_item(
    client: TestClient, db_session: Session
) -> None:
    thread_id = _create_thread(client)
    need_id = _attach(client, thread_id)
    item_keep, chunks_keep = _make_item_with_chunks(db_session, "保留", 1)
    item_gone, chunks_gone = _make_item_with_chunks(db_session, "将删除", 1)
    _, chunks_partial = _make_item_with_chunks(db_session, "部分删", 2)
    _add_log(
        db_session,
        thread_id,
        [
            chunks_keep[0].id,
            chunks_gone[0].id,
            chunks_partial[0].id,
            chunks_partial[1].id,
            uuid.uuid4(),
            "not-a-uuid",
        ],
    )
    # delete one chunk of the partial item and the whole other item
    db_session.delete(db_session.get(LibraryChunk, chunks_partial[1].id))
    db_session.delete(db_session.get(LibraryItem, item_gone.id))
    db_session.commit()
    db_session.expire_all()

    res = client.get(f"/api/v1/needs/{need_id}/library-refs")
    assert res.status_code == 200
    body = res.json()
    titles = {row["title"]: row["chunk_count"] for row in body["items"]}
    assert titles == {"保留": 1, "部分删": 1}
    assert body["total"] == 2


def test_library_refs_need_without_thread_is_empty(client: TestClient) -> None:
    created = client.post(
        "/api/v1/needs", json={"name": "无线程需求", "biz_code": "main_app"}
    )
    assert created.status_code == 201
    res = client.get(f"/api/v1/needs/{created.json()['id']}/library-refs")
    assert res.status_code == 200
    assert res.json() == {"items": [], "total": 0}


def test_library_refs_unknown_need_returns_404(client: TestClient) -> None:
    res = client.get("/api/v1/needs/n_missing/library-refs")
    assert res.status_code == 404
    assert res.json() == {"detail": "NEED_NOT_FOUND"}
