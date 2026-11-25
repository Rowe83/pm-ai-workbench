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


def _attach(client: TestClient, title: str = "NL改稿") -> str:
    thread_id = client.post("/api/v1/threads", json={"title": title}).json()["id"]
    client.patch(f"/api/v1/threads/{thread_id}", json={"picked": ["点A"]})
    return client.post(
        f"/api/v1/threads/{thread_id}/attach-need",
        json={"title": title, "biz_code": "main_app"},
    ).json()["need_id"]


def test_nl_patch_stub_updates_props_and_change(client: TestClient) -> None:
    need_id = _attach(client)
    gen = client.post(f"/api/v1/needs/{need_id}/proto/generate").json()["proto"]
    el_id = gen["document"]["elements"][0]["id"]
    version_before = gen["version"]
    res = client.post(
        f"/api/v1/needs/{need_id}/proto/patch",
        json={"message": "改成绿色", "focusElementId": el_id},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["proto"]["version"] == version_before
    props = next(
        e["props"] for e in body["proto"]["document"]["elements"] if e["id"] == el_id
    )
    assert props.get("background") == "#25a97a"
    assert body["change"]["source"] == "ai"
    assert body["change"]["by"] == "AI"
    assert body["assistant_text"]
    assert body["proto"]["document"]["changes"][0]["source"] == "ai"
    got = client.get(f"/api/v1/needs/{need_id}/proto")
    assert got.json()["document"]["elements"][0]["props"].get("background") == "#25a97a"


def test_nl_patch_final_403(client: TestClient) -> None:
    need_id = _attach(client)
    client.post(f"/api/v1/needs/{need_id}/proto/generate")
    client.post(f"/api/v1/needs/{need_id}/proto/finalize")
    res = client.post(
        f"/api/v1/needs/{need_id}/proto/patch",
        json={"message": "改成绿色", "focusElementId": "el-h1"},
    )
    assert res.status_code == 403
    assert res.json()["detail"] == "PROTO_FINAL"


def test_nl_patch_empty_message_400(client: TestClient) -> None:
    need_id = _attach(client)
    client.post(f"/api/v1/needs/{need_id}/proto/generate")
    res = client.post(
        f"/api/v1/needs/{need_id}/proto/patch",
        json={"message": "   "},
    )
    assert res.status_code == 400
    assert res.json()["detail"] == "PATCH_MESSAGE_REQUIRED"


def test_nl_patch_unknown_focus_falls_back_or_empty(client: TestClient) -> None:
    need_id = _attach(client)
    client.post(f"/api/v1/needs/{need_id}/proto/generate")
    res = client.post(
        f"/api/v1/needs/{need_id}/proto/patch",
        json={"message": "改成绿色", "focusElementId": "does-not-exist"},
    )
    assert res.status_code == 200
    assert res.json()["change"]["source"] == "ai"


def test_filter_props_accepts_border_color_aliases() -> None:
    from app.services.proto_service import _filter_props

    assert _filter_props({"borderColor": "#000"}) == {"borderColor": "#000"}
    assert _filter_props({"border": "#111"}) == {"borderColor": "#111"}
    assert _filter_props({"border_color": "#222"}) == {"borderColor": "#222"}
    assert _filter_props({"fontSize": 18}) == {"fontsize": 18}
    assert _filter_props({"unknown": 1, "color": "#f00"}) == {"color": "#f00"}
