from __future__ import annotations

from fastapi.testclient import TestClient


def test_get_seeded_decision(client: TestClient) -> None:
    response = client.get("/api/v1/needs/d1/decision")
    assert response.status_code == 200
    body = response.json()
    assert body["id"] == "dc1"
    assert len(body["decided"]) == 3
    assert len(body["rejected"]) == 1
    assert len(body["pending"]) == 2


def test_accept_delta_sets_has_decision(client: TestClient) -> None:
    missing = client.get("/api/v1/needs/d2/decision")
    assert missing.status_code == 404

    before = client.get("/api/v1/needs/d2").json()
    assert before["has_decision"] is False
    assert before["next_action"]["act"] == "go-ws"

    accepted = client.post(
        "/api/v1/needs/d2/decision/accept",
        json={
            "decided": [
                {"text": "退款须二次确认", "basis": "防重放"},
            ],
            "pending": [{"text": "超时窗口是否 24h"}],
        },
    )
    assert accepted.status_code == 200
    body = accepted.json()
    assert any(item["text"] == "退款须二次确认" for item in body["decided"])
    assert any(item["text"] == "超时窗口是否 24h" for item in body["pending"])

    after = client.get("/api/v1/needs/d2").json()
    assert after["has_decision"] is True
    assert after["next_action"]["act"] == "gen-proto"


def test_reject_delta_moves_pending(client: TestClient) -> None:
    rejected = client.post(
        "/api/v1/needs/d1/decision/reject",
        json={
            "items": [
                {
                    "text": "连续 5 次验证码错误后是否锁定账号",
                    "why": "先不做锁定",
                }
            ]
        },
    )
    assert rejected.status_code == 200
    body = rejected.json()
    assert any(
        item["text"] == "连续 5 次验证码错误后是否锁定账号"
        for item in body["rejected"]
    )
    assert all(
        item["text"] != "连续 5 次验证码错误后是否锁定账号"
        for item in body["pending"]
    )


def test_patch_decision(client: TestClient) -> None:
    patched = client.patch(
        "/api/v1/needs/d1/decision",
        json={"version": "v3", "title": "登录改版 · 结论修订"},
    )
    assert patched.status_code == 200
    assert patched.json()["version"] == "v3"
    assert patched.json()["title"] == "登录改版 · 结论修订"
