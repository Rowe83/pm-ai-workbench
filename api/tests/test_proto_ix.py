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


def _attach(client: TestClient, title: str = "Ix") -> str:
    thread_id = client.post("/api/v1/threads", json={"title": title}).json()["id"]
    client.patch(f"/api/v1/threads/{thread_id}", json={"picked": ["点A"]})
    return client.post(
        f"/api/v1/threads/{thread_id}/attach-need",
        json={"title": title, "biz_code": "main_app"},
    ).json()["need_id"]


def _el(doc: dict, el_id: str) -> dict:
    return next(e for e in doc["elements"] if e["id"] == el_id)


def test_h5_stub_has_main_and_error_interactions(client: TestClient) -> None:
    need_id = _attach(client)
    doc = client.post(f"/api/v1/needs/{need_id}/proto/generate").json()["proto"][
        "document"
    ]
    btn = _el(doc, "el-btn")
    tip = _el(doc, "el-tip")
    home = _el(doc, "el-home-text")
    assert btn["interactions"] == [
        {
            "trigger": "click",
            "actions": [{"kind": "navigate", "pageId": "page-home"}],
        }
    ]
    assert tip["interactions"] == [
        {
            "trigger": "click",
            "actions": [{"kind": "setUiState", "uiState": "error"}],
        }
    ]
    assert home["interactions"] == [
        {
            "trigger": "click",
            "actions": [{"kind": "navigate", "pageId": "page-login"}],
        }
    ]


def test_admin_stub_has_toast_interaction(client: TestClient) -> None:
    need_id = _attach(client, "IxAdmin")
    doc = client.post(
        f"/api/v1/needs/{need_id}/proto/generate",
        json={"layoutIntent": "admin"},
    ).json()["proto"]["document"]
    btn = _el(doc, "el-admin-btn")
    assert btn["interactions"][0]["actions"][0]["kind"] == "showToast"