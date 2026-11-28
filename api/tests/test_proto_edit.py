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


def _attach(client: TestClient, title: str = "Edit") -> str:
    thread_id = client.post("/api/v1/threads", json={"title": title}).json()["id"]
    client.patch(f"/api/v1/threads/{thread_id}", json={"picked": ["点A"]})
    return client.post(
        f"/api/v1/threads/{thread_id}/attach-need",
        json={"title": title, "biz_code": "main_app"},
    ).json()["need_id"]


def test_tree_patch_stub_and_undo(client: TestClient) -> None:
    need_id = _attach(client, "Edit")
    client.post(
        f"/api/v1/needs/{need_id}/proto/generate",
        json={"layoutIntent": "h5"},
    )
    before = client.get(f"/api/v1/needs/{need_id}/proto").json()["document"]
    assert before["pages"][0].get("tree")
    version_before = client.get(f"/api/v1/needs/{need_id}/proto").json()["version"]
    res = client.post(
        f"/api/v1/needs/{need_id}/proto/tree-patch",
        json={"message": "调整结构", "pageId": before["pages"][0]["id"]},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["proto"]["version"] == version_before
    after = body["proto"]["document"]
    assert after.get("previousSnapshot") is not None
    assert after["previousSnapshot"].get("previousSnapshot") in (None, {})
    assert after["pages"][0]["tree"] != before["pages"][0]["tree"]
    assert body["change"]["text"] == "AI 调整了页面结构"
    assert body["assistant_text"] == "已按你的描述调整了页面结构。"

    undo = client.post(f"/api/v1/needs/{need_id}/proto/undo")
    assert undo.status_code == 200
    undo_body = undo.json()
    assert undo_body["proto"]["version"] == version_before
    restored = undo_body["proto"]["document"]
    assert restored.get("previousSnapshot") in (None, {})
    assert restored["pages"][0]["tree"] == before["pages"][0]["tree"]
    assert undo_body["change"]["text"] == "撤销上一次改稿"

    empty = client.post(f"/api/v1/needs/{need_id}/proto/undo")
    assert empty.status_code == 400
    assert empty.json()["detail"] == "PROTO_UNDO_EMPTY"


def test_props_patch_sets_snapshot_undoable(client: TestClient) -> None:
    need_id = _attach(client, "EditProps")
    gen = client.post(f"/api/v1/needs/{need_id}/proto/generate").json()["proto"]
    el_id = gen["document"]["elements"][0]["id"]
    before_bg = (
        gen["document"]["elements"][0].get("props") or {}
    ).get("background")
    client.post(
        f"/api/v1/needs/{need_id}/proto/patch",
        json={"message": "改成绿色", "focusElementId": el_id},
    )
    doc = client.get(f"/api/v1/needs/{need_id}/proto").json()["document"]
    assert doc.get("previousSnapshot")
    patched = next(e for e in doc["elements"] if e["id"] == el_id)
    assert patched["props"].get("background") == "#25a97a"

    client.post(f"/api/v1/needs/{need_id}/proto/undo")
    restored = client.get(f"/api/v1/needs/{need_id}/proto").json()["document"]
    restored_el = next(e for e in restored["elements"] if e["id"] == el_id)
    assert restored_el["props"].get("background") == before_bg
    assert restored.get("previousSnapshot") in (None, {})


def test_tree_patch_no_tree_400(client: TestClient, db_session: Session) -> None:
    from app.models.proto import Proto

    need_id = _attach(client, "NoTree")
    client.post(f"/api/v1/needs/{need_id}/proto/generate")
    row = db_session.query(Proto).filter(Proto.need_id == need_id).one()
    doc = dict(row.document or {})
    pages = []
    for page in doc.get("pages") or []:
        p = dict(page)
        p.pop("tree", None)
        pages.append(p)
    doc["pages"] = pages
    row.document = doc
    db_session.commit()

    res = client.post(
        f"/api/v1/needs/{need_id}/proto/tree-patch",
        json={"message": "调整结构"},
    )
    assert res.status_code == 400
    assert res.json()["detail"] == "PROTO_NO_TREE"


def test_tree_patch_final_403(client: TestClient) -> None:
    need_id = _attach(client)
    client.post(f"/api/v1/needs/{need_id}/proto/generate")
    client.post(f"/api/v1/needs/{need_id}/proto/finalize")
    res = client.post(
        f"/api/v1/needs/{need_id}/proto/tree-patch",
        json={"message": "x"},
    )
    assert res.status_code == 403
    assert res.json()["detail"] == "PROTO_FINAL"
