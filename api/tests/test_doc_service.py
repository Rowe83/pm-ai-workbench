from __future__ import annotations

from typing import Any, Iterator

import pytest
from fastapi.testclient import TestClient

from app.agents import gateway as gateway_mod
from app.agents.gateway import AiGatewayError
from app.config import get_settings


def _full_stub_doc() -> str:
    return (
        "# 背景\n背景\n\n# 目标\n目标\n\n# 范围\n范围\n\n"
        "# 页面与交互概览\n概览\n\n# 验收要点\n验收\n"
    )


class _FakeGateway:
    def chat_stream(self, messages: list[dict[str, str]], **_: Any) -> Iterator[str]:
        yield _full_stub_doc()

    def chat(self, messages: list[dict[str, str]], **_: Any) -> dict[str, Any]:
        return {"choices": [{"message": {"content": "[]"}}]}


class _StreamFailsGateway(_FakeGateway):
    def chat_stream(self, messages: list[dict[str, str]], **_: Any) -> Iterator[str]:
        raise AiGatewayError("UPSTREAM", "boom")
        yield ""


class _GapsFailsGateway(_FakeGateway):
    def chat(self, messages: list[dict[str, str]], **_: Any) -> dict[str, Any]:
        raise AiGatewayError("UPSTREAM", "boom")


class _EmptyMarkdownGateway(_FakeGateway):
    def chat_stream(self, messages: list[dict[str, str]], **_: Any) -> Iterator[str]:
        yield "   "


@pytest.fixture(autouse=True)
def _force_stub_gateway(monkeypatch: pytest.MonkeyPatch) -> Iterator[None]:
    monkeypatch.setenv("PM_AI_GATEWAY_MODE", "stub")
    get_settings.cache_clear()
    gateway_mod.get_ai_gateway.cache_clear()
    yield
    get_settings.cache_clear()
    gateway_mod.get_ai_gateway.cache_clear()


@pytest.fixture
def fake_gateway(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(
        "app.services.doc_service.get_ai_gateway", lambda: _FakeGateway()
    )


def _use_gateway(monkeypatch: pytest.MonkeyPatch, gateway: _FakeGateway) -> None:
    monkeypatch.setattr("app.services.doc_service.get_ai_gateway", lambda: gateway)


def _attach(client: TestClient, title: str = "Doc") -> str:
    thread_id = client.post("/api/v1/threads", json={"title": title}).json()["id"]
    client.patch(f"/api/v1/threads/{thread_id}", json={"picked": ["点A"]})
    return client.post(
        f"/api/v1/threads/{thread_id}/attach-need",
        json={"title": title, "biz_code": "main_app"},
    ).json()["need_id"]


def _attach_final(client: TestClient, title: str) -> str:
    need_id = _attach(client, title)
    client.post(f"/api/v1/needs/{need_id}/proto/generate")
    client.post(f"/api/v1/needs/{need_id}/proto/finalize")
    return need_id


def _doc_messages(client: TestClient, need_id: str) -> list[dict[str, Any]]:
    rows = client.get(f"/api/v1/needs/{need_id}/messages").json()["messages"]
    return [r for r in rows if r["role"] == "doc"]


def test_generate_doc_rejected_when_not_final(client: TestClient, fake_gateway: None) -> None:
    need_id = _attach(client)
    client.post(f"/api/v1/needs/{need_id}/proto/generate")
    res = client.post(f"/api/v1/needs/{need_id}/doc/generate")
    assert res.status_code == 400
    assert res.json()["detail"] == "PROTO_NOT_FINAL"


def test_generate_doc_after_finalize_sets_doc_ready(client: TestClient, fake_gateway: None) -> None:
    need_id = _attach_final(client, "Doc2")
    res = client.post(f"/api/v1/needs/{need_id}/doc/generate")
    assert res.status_code == 200
    body = res.json()
    assert body["message"]["role"] == "doc"
    assert body["message"]["content"].startswith("# 背景")
    assert body["message"]["meta"]["draft_version"] == 1
    assert body["message"]["meta"]["version"] == 1
    assert body["message"]["meta"]["command"] == "gen_doc"
    assert body["gaps"] == []
    needs = client.get(f"/api/v1/needs/{need_id}").json()
    assert needs["doc_ready"] is True


def test_need_chat_gen_doc_replaces_stub(client: TestClient, fake_gateway: None) -> None:
    need_id = _attach_final(client, "Doc3")
    res = client.post(
        f"/api/v1/needs/{need_id}/messages",
        json={"content": "出文档", "client_command": "gen_doc"},
    )
    assert res.status_code in (200, 201)
    assert "已收到出文档请求" not in res.text
    reply = res.json()["messages"][1]
    assert reply["role"] == "doc"
    assert reply["content"].startswith("# 背景")


def test_need_chat_gen_doc_rejected_when_not_final(client: TestClient, fake_gateway: None) -> None:
    need_id = _attach(client, "Doc4")
    client.post(f"/api/v1/needs/{need_id}/proto/generate")
    res = client.post(
        f"/api/v1/needs/{need_id}/messages",
        json={"content": "出文档", "client_command": "gen_doc"},
    )
    assert res.status_code == 400
    assert res.json()["detail"] == "PROTO_NOT_FINAL"
    rows = client.get(f"/api/v1/needs/{need_id}/messages").json()["messages"]
    assert all(r["role"] != "user" for r in rows)


@pytest.mark.parametrize(
    "gateway",
    [_StreamFailsGateway(), _GapsFailsGateway(), _EmptyMarkdownGateway()],
    ids=["stream-error", "gaps-error", "empty-markdown"],
)
def test_generate_doc_failure_returns_502_and_keeps_state(
    client: TestClient, monkeypatch: pytest.MonkeyPatch, gateway: _FakeGateway
) -> None:
    need_id = _attach_final(client, "Doc5")
    _use_gateway(monkeypatch, gateway)
    before = client.get(f"/api/v1/needs/{need_id}").json()["doc_ready"]
    res = client.post(f"/api/v1/needs/{need_id}/doc/generate")
    assert res.status_code == 502
    assert res.json()["detail"] == "DOC_GENERATION_FAILED"
    assert _doc_messages(client, need_id) == []
    assert client.get(f"/api/v1/needs/{need_id}").json()["doc_ready"] is before


def test_need_chat_gen_doc_failure_writes_system_message(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    need_id = _attach_final(client, "Doc6")
    _use_gateway(monkeypatch, _StreamFailsGateway())
    before = client.get(f"/api/v1/needs/{need_id}").json()["doc_ready"]
    res = client.post(
        f"/api/v1/needs/{need_id}/messages",
        json={"content": "出文档", "client_command": "gen_doc"},
    )
    assert res.status_code == 200
    user, reply = res.json()["messages"]
    assert user["role"] == "user"
    assert user["meta"] == {"command": "gen_doc"}
    assert reply["role"] == "system"
    assert reply["content"] == "出文档失败，请稍后重试。"
    assert reply["meta"] == {"command": "gen_doc", "docGenerationFailed": True}
    assert _doc_messages(client, need_id) == []
    assert client.get(f"/api/v1/needs/{need_id}").json()["doc_ready"] is before


def test_generate_doc_unknown_need_404(client: TestClient, fake_gateway: None) -> None:
    res = client.post("/api/v1/needs/nope/doc/generate")
    assert res.status_code == 404
    assert res.json()["detail"] == "NEED_NOT_FOUND"
