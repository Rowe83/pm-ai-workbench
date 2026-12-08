from __future__ import annotations

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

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


def test_nl_patch_d2_empty_elements_materializes_and_patches(
    client: TestClient,
    db_session: Session,
) -> None:
    """Live/LLM docs often have D2 trees with elements:[]; patch must still work."""
    from app.models.proto import Proto

    need_id = _attach(client, title="D2空elements改稿")
    client.post(f"/api/v1/needs/{need_id}/proto/generate")

    row = db_session.query(Proto).filter(Proto.need_id == need_id).one()
    doc = dict(row.document or {})
    doc["elements"] = []
    doc["pages"] = [
        {
            "id": "p_sign_entry",
            "name": "签署入口",
            "order": 0,
            "tree": {
                "id": "root",
                "type": "PageShell",
                "children": [
                    {
                        "id": "refresh_entry",
                        "type": "Button",
                        "props": {"text": "刷新状态", "variant": "primary"},
                    }
                ],
            },
        }
    ]
    row.document = doc
    db_session.commit()

    res = client.post(
        f"/api/v1/needs/{need_id}/proto/patch",
        json={
            "message": "主色换成青绿",
            "focusElementId": "el-refresh_entry",
            "pageId": "p_sign_entry",
        },
    )
    assert res.status_code == 200, res.text
    body = res.json()
    els = body["proto"]["document"]["elements"]
    assert any(el["id"] == "el-refresh_entry" for el in els)
    btn_el = next(el for el in els if el["id"] == "el-refresh_entry")
    assert btn_el["props"].get("background") == "#25a97a"
    tree_btn = body["proto"]["document"]["pages"][0]["tree"]["children"][0]
    assert tree_btn["bindElementId"] == "el-refresh_entry"
    assert tree_btn["style"]["background"] == "#25a97a"


def test_filter_props_accepts_border_color_aliases() -> None:
    from app.services.proto_service import _filter_props

    assert _filter_props({"borderColor": "#000"}) == {"borderColor": "#000"}
    assert _filter_props({"border": "#111"}) == {"borderColor": "#111"}
    assert _filter_props({"border_color": "#222"}) == {"borderColor": "#222"}
    assert _filter_props({"fontSize": 18}) == {"fontsize": 18}
    assert _filter_props({"unknown": 1, "color": "#f00"}) == {"color": "#f00"}


def test_filter_props_accepts_font_weight_and_bold_alias() -> None:
    from app.services.proto_service import _filter_props

    assert _filter_props({"fontWeight": "bold"}) == {"fontWeight": "bold"}
    assert _filter_props({"bold": True}) == {"fontWeight": "bold"}
    assert _filter_props({"font_weight": "600"}) == {"fontWeight": "bold"}
    assert _filter_props({"bold": False}) == {"fontWeight": "normal"}


def test_filter_props_accepts_list_item_tag_aliases() -> None:
    from app.services.proto_service import _filter_props

    assert _filter_props({"tag": "已签署"}) == {"tag": "已签署"}
    assert _filter_props({"status": "未签署"}) == {"tag": "未签署"}
    assert _filter_props({"statusText": "已签署"}) == {"statusText": "已签署"}
