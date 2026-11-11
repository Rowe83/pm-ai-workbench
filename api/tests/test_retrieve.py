from __future__ import annotations

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.knowledge.retrieve import CrossKbDenied, assert_hits_in_corpus, retrieve
from app.models.biz_line import BizLine
from app.models.library import LibraryItem, RetrievalLog, RetrievalMode
from app.models.need import Need


def test_cross_biz_silent_recall_is_denied(db_session: Session) -> None:
    main_app = db_session.scalar(select(BizLine).where(BizLine.code == "main_app"))
    platform = db_session.scalar(select(BizLine).where(BizLine.code == "platform"))
    assert main_app and platform

    foreign = db_session.scalar(
        select(LibraryItem).where(LibraryItem.biz_line_id == platform.id)
    )
    assert foreign is not None

    with pytest.raises(CrossKbDenied):
        assert_hits_in_corpus([foreign], main_app.id)

    hits, resolved, _mode, _degraded = retrieve(
        db_session,
        query="短信",
        biz_line_id=main_app.id,
        top_k=20,
        mode=RetrievalMode.keyword,
    )
    assert resolved == main_app.id
    assert all(
        (hit["biz_line_id"] == main_app.id) or (hit["scope"] == "public")
        for hit in hits
    )
    assert all(hit["id"] != foreign.id for hit in hits)


def test_retrieve_no_biz_line(client: TestClient, db_session: Session) -> None:
    need = db_session.get(Need, "d2")
    assert need is not None
    assert need.biz_line_id is None

    response = client.post(
        "/api/v1/library/retrieve",
        json={"need_id": "d2", "query": "退款"},
    )
    assert response.status_code == 400
    assert response.json()["detail"] == "NO_BIZ_LINE"


def test_retrieve_ok_writes_log(client: TestClient, db_session: Session) -> None:
    before = db_session.scalar(select(func.count()).select_from(RetrievalLog)) or 0
    response = client.post(
        "/api/v1/library/retrieve",
        json={
            "need_id": "d1",
            "query": "验证码",
            "top_k": 5,
            "modes": ["keyword"],
        },
    )
    assert response.status_code == 200
    body = response.json()
    assert body["mode"] == "keyword"
    assert isinstance(body["hits"], list)
    # force session to see committed log from API session — same sqlite StaticPool
    db_session.expire_all()
    after = db_session.scalar(select(func.count()).select_from(RetrievalLog)) or 0
    assert after == before + 1


def test_citations_and_recalc(client: TestClient) -> None:
    listed = client.get("/api/v1/library/items", params={"kb": "main_app"})
    item_id = listed.json()["items"][0]["id"]

    created = client.post(
        f"/api/v1/library/items/{item_id}/citations",
        json={"consumer_type": "decision", "consumer_id": "dec-1"},
    )
    assert created.status_code == 201

    cites = client.get(f"/api/v1/library/items/{item_id}/citations")
    assert cites.status_code == 200
    assert len(cites.json()) >= 1

    recalc = client.post(f"/api/v1/library/items/{item_id}/recalc-refs")
    assert recalc.status_code == 200
    assert recalc.json()["ref_count"] >= 1
