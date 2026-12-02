from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from app.agents import gateway as gateway_mod
from app.config import get_settings


@pytest.fixture(autouse=True)
def _force_stub_gateway(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("PM_AI_GATEWAY_MODE", "stub")
    get_settings.cache_clear()
    gateway_mod.get_ai_gateway.cache_clear()
    yield
    get_settings.cache_clear()
    gateway_mod.get_ai_gateway.cache_clear()


def _attach(client: TestClient, title: str = "Pre") -> str:
    thread_id = client.post("/api/v1/threads", json={"title": title}).json()["id"]
    client.patch(f"/api/v1/threads/{thread_id}", json={"picked": ["点A"]})
    return client.post(
        f"/api/v1/threads/{thread_id}/attach-need",
        json={"title": title, "biz_code": "main_app"},
    ).json()["need_id"]


def test_get_preflight_clean_h5_ok(client: TestClient) -> None:
    need_id = _attach(client)
    client.post(f"/api/v1/needs/{need_id}/proto/generate")
    res = client.get(f"/api/v1/needs/{need_id}/proto/preflight")
    assert res.status_code == 200
    body = res.json()
    assert body["ok"] is True
    assert body["errors"] == []


def test_finalize_blocked_by_bind_invalid(client: TestClient) -> None:
    need_id = _attach(client)
    client.post(f"/api/v1/needs/{need_id}/proto/generate")
    doc = client.get(f"/api/v1/needs/{need_id}/proto").json()["document"]
    page = doc["pages"][0]
    tree = page.get("tree") or {"id": "r", "type": "stack", "children": []}
    children = list(tree.get("children") or [])
    children.append(
        {"id": "n-bad-bind", "type": "button", "bindElementId": "missing-el"}
    )
    page["tree"] = {**tree, "children": children}
    client.patch(f"/api/v1/needs/{need_id}/proto", json={"document": doc})

    res = client.post(f"/api/v1/needs/{need_id}/proto/finalize")
    assert res.status_code == 400
    detail = res.json()["detail"]
    assert detail["code"] == "PROTO_PREFLIGHT_FAILED"
    assert any(e["code"] == "BIND_INVALID" for e in detail["errors"])
    still = client.get(f"/api/v1/needs/{need_id}/proto").json()["document"]
    assert still["status"] == "explore"


def test_finalize_allowed_with_orphan_warnings(client: TestClient) -> None:
    need_id = _attach(client)
    client.post(f"/api/v1/needs/{need_id}/proto/generate")
    doc = client.get(f"/api/v1/needs/{need_id}/proto").json()["document"]
    for el in doc["elements"]:
        el["docClauseId"] = None
    client.patch(f"/api/v1/needs/{need_id}/proto", json={"document": doc})

    pre = client.get(f"/api/v1/needs/{need_id}/proto/preflight").json()
    assert pre["ok"] is True
    assert any(w["code"] == "ORPHAN_LOW" for w in pre["warnings"])

    res = client.post(f"/api/v1/needs/{need_id}/proto/finalize")
    assert res.status_code == 200
    assert res.json()["proto"]["document"]["status"] == "final"


def test_needchat_finalize_preflight_failed_returns_system_message(
    client: TestClient,
) -> None:
    need_id = _attach(client)
    client.post(f"/api/v1/needs/{need_id}/proto/generate")
    doc = client.get(f"/api/v1/needs/{need_id}/proto").json()["document"]
    page = doc["pages"][0]
    tree = page.get("tree") or {"id": "r", "type": "stack", "children": []}
    children = list(tree.get("children") or [])
    children.append(
        {"id": "n-bad-bind", "type": "button", "bindElementId": "missing-el"}
    )
    page["tree"] = {**tree, "children": children}
    client.patch(f"/api/v1/needs/{need_id}/proto", json={"document": doc})

    res = client.post(
        f"/api/v1/needs/{need_id}/messages",
        json={"content": "定稿原型", "client_command": "finalize_proto"},
    )
    assert res.status_code == 200
    user, reply = res.json()["messages"]
    assert user["role"] == "user"
    assert reply["role"] == "system"
    assert reply["content"] == "定稿未通过：存在 1 个阻断问题，请先在画布修复后再定稿。"
    assert reply["meta"] == {"command": "finalize_proto", "preflightFailed": True}
    still = client.get(f"/api/v1/needs/{need_id}/proto").json()["document"]
    assert still["status"] == "explore"
    listed = client.get(f"/api/v1/needs/{need_id}/messages").json()["messages"]
    assert [m["role"] for m in listed if m["content"] == "定稿原型"] == ["user"]
