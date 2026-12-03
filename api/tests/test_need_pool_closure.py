from __future__ import annotations

import uuid

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.agents import gateway as gateway_mod
from app.config import get_settings
from app.models.decision import Decision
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
