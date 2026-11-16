from __future__ import annotations

from fastapi.testclient import TestClient


PLACEHOLDER = "（占位）AI 回复将在 ThinkAgent（T2）接入后流式生成。"


def test_create_and_list_thread(client: TestClient) -> None:
    created = client.post("/api/v1/threads", json={"title": "登录改版"})
    assert created.status_code == 201
    body = created.json()
    assert body["mode"] == "solo"
    assert body["status"] == "open"
    assert body["title"] == "登录改版"
    listed = client.get("/api/v1/threads")
    assert listed.status_code == 200
    ids = [item["id"] for item in listed.json()["items"]]
    assert body["id"] in ids


def test_post_message_adds_user_and_placeholder(client: TestClient) -> None:
    thread_id = client.post("/api/v1/threads", json={}).json()["id"]
    before = client.get(f"/api/v1/threads/{thread_id}").json()["updated_at"]
    posted = client.post(
        f"/api/v1/threads/{thread_id}/messages",
        json={"content": "验证码改成 4 位"},
    )
    assert posted.status_code == 201
    detail = client.get(f"/api/v1/threads/{thread_id}").json()
    roles = [m["role"] for m in detail["messages"]]
    assert roles[-2:] == ["user", "assistant"]
    assert detail["messages"][-1]["content"] == PLACEHOLDER
    assert detail["updated_at"] >= before


def test_patch_picked(client: TestClient) -> None:
    thread_id = client.post("/api/v1/threads", json={}).json()["id"]
    patched = client.patch(
        f"/api/v1/threads/{thread_id}",
        json={"picked": ["点1", "点2"]},
    )
    assert patched.status_code == 200
    assert patched.json()["picked"] == ["点1", "点2"]
    cleared = client.patch(f"/api/v1/threads/{thread_id}", json={"picked": []})
    assert cleared.json()["picked"] == []


def test_thread_not_found(client: TestClient) -> None:
    response = client.get(
        "/api/v1/threads/00000000-0000-0000-0000-000000000000"
    )
    assert response.status_code == 404
    assert response.json()["detail"] == "THREAD_NOT_FOUND"


def test_empty_message_content(client: TestClient) -> None:
    thread_id = client.post("/api/v1/threads", json={}).json()["id"]
    response = client.post(
        f"/api/v1/threads/{thread_id}/messages",
        json={"content": "  "},
    )
    assert response.status_code == 400
    assert response.json()["detail"] == "EMPTY_CONTENT"