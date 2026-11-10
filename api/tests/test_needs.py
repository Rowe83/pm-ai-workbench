from __future__ import annotations

from fastapi.testclient import TestClient

from app.seed.needs import EXPECTED_NEED_COUNT


def test_list_and_get_need_with_next_action(client: TestClient) -> None:
    listed = client.get("/api/v1/needs")
    assert listed.status_code == 200
    body = listed.json()
    assert body["total"] == EXPECTED_NEED_COUNT

    d1 = client.get("/api/v1/needs/d1")
    assert d1.status_code == 200
    payload = d1.json()
    assert payload["name"] == "登录改版"
    assert payload["has_decision"] is True
    assert payload["proto_ready"] is True
    assert payload["proto_final"] is False
    assert payload["stage"] == 2
    assert payload["next_action"]["act"] == "finalize"

    d2 = client.get("/api/v1/needs/d2").json()
    assert d2["next_action"]["act"] == "go-ws"
    assert d2["stage"] == 0

    d3 = client.get("/api/v1/needs/d3").json()
    assert d3["archived"] is True
    assert d3["next_action"]["label"] == "已交付"


def test_create_and_patch_need(client: TestClient) -> None:
    created = client.post(
        "/api/v1/needs",
        json={
            "id": "d9",
            "name": "新建需求演示",
            "biz_code": "platform",
            "has_decision": True,
        },
    )
    assert created.status_code == 201
    body = created.json()
    assert body["id"] == "d9"
    assert body["biz_code"] == "platform"
    assert body["next_action"]["act"] == "gen-proto"

    patched = client.patch(
        "/api/v1/needs/d9",
        json={"proto_ready": True, "proto_final": True, "doc_ready": True},
    )
    assert patched.status_code == 200
    assert patched.json()["next_action"]["act"] == "pack"

    missing = client.get("/api/v1/needs/missing")
    assert missing.status_code == 404
