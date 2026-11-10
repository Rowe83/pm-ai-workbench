from __future__ import annotations

from fastapi.testclient import TestClient
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.library import LibraryItem, SensitivityLevel
from app.seed.library_items import EXPECTED_LIBRARY_ITEM_COUNT
from app.seed.needs import EXPECTED_ARCHIVED_NEED_COUNT


def test_seed_library_item_count(db_session: Session) -> None:
    count = db_session.scalar(select(func.count()).select_from(LibraryItem))
    assert count == EXPECTED_LIBRARY_ITEM_COUNT
    levels = set(db_session.scalars(select(LibraryItem.level)).all())
    assert SensitivityLevel.L3 in levels


def test_library_nav_and_list(client: TestClient) -> None:
    nav = client.get("/api/v1/library/nav")
    assert nav.status_code == 200
    body = nav.json()
    assert body["all_count"] == EXPECTED_LIBRARY_ITEM_COUNT + EXPECTED_ARCHIVED_NEED_COUNT
    assert any(row["code"] == "main_app" and row["count"] >= 2 for row in body["biz"])
    assert any(row["code"] == "design" and row["count"] >= 1 for row in body["common"])
    assert any(
        row["code"] == "need" and row["count"] == EXPECTED_ARCHIVED_NEED_COUNT
        for row in body["common"]
    )

    listed = client.get("/api/v1/library/items", params={"kb": "all", "q": "验证码"})
    assert listed.status_code == 200
    payload = listed.json()
    assert payload["total"] >= 1
    assert any("验证码" in item["title"] or "验证码" in item["snippet"] for item in payload["items"])

    stale = client.get("/api/v1/library/items", params={"kb": "main_app", "type": "clause"})
    assert stale.status_code == 200
    assert any(item["stale"] for item in stale.json()["items"])


def test_archived_need_projections(client: TestClient) -> None:
    need_kb = client.get("/api/v1/library/items", params={"kb": "need"})
    assert need_kb.status_code == 200
    need_body = need_kb.json()
    assert need_body["total"] == EXPECTED_ARCHIVED_NEED_COUNT
    assert all(item["kind"] == "need" for item in need_body["items"])
    assert {item["need_id"] for item in need_body["items"]} == {"d0", "d3"}
    assert all(item["id"].startswith("need:") for item in need_body["items"])
    assert all(item["source_uri"].startswith("/make/") for item in need_body["items"])

    main_app = client.get("/api/v1/library/items", params={"kb": "main_app"})
    assert main_app.status_code == 200
    main_items = main_app.json()["items"]
    assert any(item["kind"] == "need" and item["need_id"] == "d0" for item in main_items)
    assert all(item.get("need_id") != "d3" for item in main_items)

    design = client.get("/api/v1/library/items", params={"kb": "design"})
    assert design.status_code == 200
    assert all(item["kind"] == "item" for item in design.json()["items"])


def test_design_system_and_connector_status(client: TestClient) -> None:
    ds = client.get("/api/v1/library/design-system")
    assert ds.status_code == 200
    ds_body = ds.json()
    assert ds_body["id"] == "ds-huacai-v3"
    assert ds_body["version"] == "v3.2"
    assert len(ds_body["colors"]) >= 1
    assert len(ds_body["components"]) >= 1

    connector = client.get("/api/v1/library/connector-status")
    assert connector.status_code == 200
    conn_body = connector.json()
    assert conn_body["name"] == "飞书（私有化）"
    assert conn_body["ok"] is False
    assert conn_body["status"] == "degraded"


def test_library_create_get_patch(client: TestClient) -> None:
    created = client.post(
        "/api/v1/library/items",
        json={
            "title": "手建条款 · 频控说明",
            "type": "clause",
            "biz_code": "platform",
            "snippet": "手工录入演示",
            "body_text": "正文：单号频控",
            "level": "L2",
        },
    )
    assert created.status_code == 201
    item_id = created.json()["id"]

    detail = client.get(f"/api/v1/library/items/{item_id}")
    assert detail.status_code == 200
    assert detail.json()["body_text"] == "正文：单号频控"

    patched = client.patch(
        f"/api/v1/library/items/{item_id}",
        json={"stale": True, "stale_note": "演示陈旧"},
    )
    assert patched.status_code == 200
    assert patched.json()["stale"] is True
    assert patched.json()["stale_note"] == "演示陈旧"


def test_library_upload(client: TestClient) -> None:
    response = client.post(
        "/api/v1/library/items/upload",
        data={
            "title": "上传备忘",
            "type": "user",
            "biz_code": "main_app",
            "level": "L3",
        },
        files={"file": ("note.txt", b"hello library upload", "text/plain")},
    )
    assert response.status_code == 201
    body = response.json()
    assert body["level"] == "L3"
    assert body["source_kind"] == "upload"
    assert "hello library upload" in (body["body_text"] or "")
