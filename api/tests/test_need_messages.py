from __future__ import annotations

from typing import Any, Iterator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.agents.gateway import get_ai_gateway
from app.config import get_settings
from app.models.need import Need
from app.services.need_messages import parse_need_command


def _attach(client: TestClient, title: str = "登录改版") -> str:
    thread_id = client.post("/api/v1/threads", json={"title": title}).json()["id"]
    client.patch(
        f"/api/v1/threads/{thread_id}",
        json={"picked": ["点A"]},
    )
    body = client.post(
        f"/api/v1/threads/{thread_id}/attach-need",
        json={"title": title, "biz_code": "main_app"},
    ).json()
    return body["need_id"]


def test_parse_prefers_client_command() -> None:
    assert parse_need_command("出文档", "gen_proto") == "gen_proto"


def test_parse_proto_before_doc_when_both() -> None:
    assert parse_need_command("请生成原型并出文档", None) == "gen_proto"


def test_parse_doc_keyword() -> None:
    assert parse_need_command("帮我出文档", None) == "gen_doc"


def test_parse_idle() -> None:
    assert parse_need_command("验证码改四位", None) is None


def test_attach_seeds_system_opener(client: TestClient) -> None:
    need_id = _attach(client, "登录改版")
    res = client.get(f"/api/v1/needs/{need_id}/messages")
    assert res.status_code == 200
    msgs = res.json()["messages"]
    assert len(msgs) == 1
    assert msgs[0]["role"] == "system"
    assert msgs[0]["content"] == "已从聊需求挂入 · 登录改版。可聊补充，或点下方命令。"


def test_idle_chat_dual_write(client: TestClient, db_session: Session) -> None:
    need_id = _attach(client)
    before = db_session.get(Need, need_id)
    assert before is not None
    flags = (
        before.proto_ready,
        before.proto_final,
        before.doc_ready,
        before.pkg_ready,
    )
    res = client.post(
        f"/api/v1/needs/{need_id}/messages",
        json={"content": "验证码改四位"},
    )
    assert res.status_code == 200
    pair = res.json()["messages"]
    assert len(pair) == 2
    assert pair[0]["role"] == "user"
    assert pair[0]["content"] == "验证码改四位"
    assert pair[0]["meta"] is None
    assert pair[1]["role"] == "assistant"
    assert pair[1]["content"] == "已记下。可用命令：生成原型 / 出文档。"
    assert pair[1]["meta"] is None

    listed = client.get(f"/api/v1/needs/{need_id}/messages").json()["messages"]
    assert len(listed) == 3  # system + user + assistant

    db_session.refresh(before)
    assert (
        before.proto_ready,
        before.proto_final,
        before.doc_ready,
        before.pkg_ready,
    ) == flags


def test_client_command_proto(client: TestClient) -> None:
    need_id = _attach(client)
    res = client.post(
        f"/api/v1/needs/{need_id}/messages",
        json={"content": "生成原型", "client_command": "gen_proto"},
    )
    assert res.status_code == 200
    user, reply = res.json()["messages"]
    assert user["meta"] == {"command": "gen_proto"}
    assert reply["role"] == "proto"
    assert "探索稿 v1" in reply["content"]
    assert "后续波次接入" not in reply["content"]
    assert reply["meta"] == {"command": "gen_proto", "version": 1}
    assert client.get(f"/api/v1/needs/{need_id}/proto").status_code == 200


def test_keyword_doc(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    class _Gateway:
        def chat_stream(self, messages: list, **_: Any) -> Iterator[str]:
            yield "# 草稿"

        def chat(self, messages: list, **_: Any) -> dict:
            return {"choices": [{"message": {"content": "[]"}}]}

    monkeypatch.setenv("PM_AI_GATEWAY_MODE", "stub")
    get_settings.cache_clear()
    get_ai_gateway.cache_clear()
    monkeypatch.setattr("app.services.doc_service.get_ai_gateway", lambda: _Gateway())
    need_id = _attach(client)
    client.post(f"/api/v1/needs/{need_id}/proto/generate")
    client.post(f"/api/v1/needs/{need_id}/proto/finalize")
    res = client.post(
        f"/api/v1/needs/{need_id}/messages",
        json={"content": "请出文档"},
    )
    assert res.status_code == 200
    _, reply = res.json()["messages"]
    assert reply["role"] == "doc"
    assert reply["meta"]["command"] == "gen_doc"


def test_unknown_need_404(client: TestClient) -> None:
    assert (
        client.get("/api/v1/needs/n_missing/messages").status_code == 404
    )
    assert (
        client.post(
            "/api/v1/needs/n_missing/messages",
            json={"content": "hi"},
        ).status_code
        == 404
    )


def test_empty_content_422(client: TestClient) -> None:
    need_id = _attach(client)
    res = client.post(
        f"/api/v1/needs/{need_id}/messages",
        json={"content": "   "},
    )
    assert res.status_code == 422


def test_invalid_client_command_422(client: TestClient) -> None:
    need_id = _attach(client)
    res = client.post(
        f"/api/v1/needs/{need_id}/messages",
        json={"content": "x", "client_command": "nope"},
    )
    assert res.status_code == 422