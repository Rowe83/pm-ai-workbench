from __future__ import annotations

import json
from typing import Any, Iterator, List, Tuple

import pytest
from fastapi.testclient import TestClient


def _parse_sse(body: str) -> List[Tuple[str, dict]]:
    events: List[Tuple[str, dict]] = []
    event_name = "message"
    data_lines: List[str] = []
    for line in body.splitlines():
        if line.startswith("event:"):
            event_name = line[6:].strip()
        elif line.startswith("data:"):
            data_lines.append(line[5:].lstrip())
        elif line == "":
            if data_lines:
                payload = json.loads("\n".join(data_lines))
                events.append((event_name, payload))
            event_name = "message"
            data_lines = []
    if data_lines:
        events.append((event_name, json.loads("\n".join(data_lines))))
    return events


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


def test_post_message_sse_persists_assistant(client: TestClient) -> None:
    thread_id = client.post("/api/v1/threads", json={}).json()["id"]
    before = client.get(f"/api/v1/threads/{thread_id}").json()["updated_at"]
    posted = client.post(
        f"/api/v1/threads/{thread_id}/messages",
        json={"content": "验证码改成 4 位"},
    )
    assert posted.status_code == 200
    assert "text/event-stream" in posted.headers.get("content-type", "")
    events = _parse_sse(posted.text)
    names = [name for name, _ in events]
    assert names[0] == "meta"
    assert "token" in names
    assert names[-1] == "done"
    assert names.count("meta") == 1
    assert "error" not in names
    meta = events[0][1]
    assert meta["thread_id"] == thread_id
    done = events[-1][1]
    tokens = "".join(data["delta"] for name, data in events if name == "token")
    assert tokens == done["content"]
    detail = client.get(f"/api/v1/threads/{thread_id}").json()
    roles = [m["role"] for m in detail["messages"]]
    assert roles[-2:] == ["user", "assistant"]
    assert detail["messages"][-2]["id"] == meta["user_message_id"]
    assert detail["messages"][-1]["id"] == done["assistant_message_id"]
    assert detail["messages"][-1]["content"] == done["content"]
    assert "占位" not in detail["messages"][-1]["content"]
    assert detail["updated_at"] >= before


def test_post_message_gateway_error_keeps_user_only(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    from app.agents import gateway as gateway_mod

    def boom(*_a: Any, **_k: Any) -> Iterator[str]:
        raise gateway_mod.AiGatewayError("GATEWAY_HTTP", "forced failure")
        yield  # pragma: no cover

    monkeypatch.setattr(gateway_mod.AiGatewayAdapter, "chat_stream", boom)
    thread_id = client.post("/api/v1/threads", json={}).json()["id"]
    posted = client.post(
        f"/api/v1/threads/{thread_id}/messages",
        json={"content": "会失败"},
    )
    assert posted.status_code == 200
    events = _parse_sse(posted.text)
    names = [name for name, _ in events]
    assert names[0] == "meta"
    assert names[-1] == "error"
    assert "done" not in names
    assert events[-1][1] == {"code": "GATEWAY_HTTP", "message": "forced failure"}
    detail = client.get(f"/api/v1/threads/{thread_id}").json()
    assert [m["role"] for m in detail["messages"]] == ["user"]


def test_rule_title_on_default_thread(client: TestClient) -> None:
    thread_id = client.post("/api/v1/threads", json={}).json()["id"]
    long_text = "这是一段用来截断标题的足够长的用户输入内容一二三四五六七八九十"
    posted = client.post(
        f"/api/v1/threads/{thread_id}/messages",
        json={"content": long_text},
    )
    meta = _parse_sse(posted.text)[0][1]
    detail = client.get(f"/api/v1/threads/{thread_id}").json()
    assert detail["title"] != "新对话"
    assert len(detail["title"]) <= 31  # 30 + optional ellipsis
    assert detail["title"] == long_text[:30] + "…"
    assert meta["title"] == detail["title"]


def test_rule_title_not_overwritten(client: TestClient) -> None:
    thread_id = client.post("/api/v1/threads", json={"title": "登录改版"}).json()["id"]
    client.post(
        f"/api/v1/threads/{thread_id}/messages",
        json={"content": "另一个话题"},
    )
    assert client.get(f"/api/v1/threads/{thread_id}").json()["title"] == "登录改版"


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