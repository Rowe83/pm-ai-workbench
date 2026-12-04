from __future__ import annotations

import json
from typing import Any, Dict, Iterator, List, Tuple

import pytest
from fastapi.testclient import TestClient

from app.agents import gateway as gateway_mod
from app.agents.gateway import AiGatewayError
from app.config import get_settings

_GAPS_JSON = '[{"code": "MISSING_ACCEPTANCE", "message": "缺验收标准"}]'


def _full_stub_doc() -> str:
    return (
        "# 背景\n背景\n\n# 目标\n目标\n\n# 范围\n范围\n\n"
        "# 页面与交互概览\n概览\n\n# 验收要点\n验收\n"
    )


class _FakeGateway:
    def chat_stream(self, messages: List[Dict[str, str]], **_: Any) -> Iterator[str]:
        text = _full_stub_doc()
        yield text[:12]
        yield text[12:]

    def chat(self, messages: List[Dict[str, str]], **_: Any) -> Dict[str, Any]:
        return {"choices": [{"message": {"content": _GAPS_JSON}}]}


class _StreamFailsMidwayGateway(_FakeGateway):
    def chat_stream(self, messages: List[Dict[str, str]], **_: Any) -> Iterator[str]:
        yield "# 标题"
        raise AiGatewayError("UPSTREAM", "secret-upstream-detail")


class _GapsFailsGateway(_FakeGateway):
    def chat(self, messages: List[Dict[str, str]], **_: Any) -> Dict[str, Any]:
        raise AiGatewayError("UPSTREAM", "boom")


class _EmptyMarkdownGateway(_FakeGateway):
    def chat_stream(self, messages: List[Dict[str, str]], **_: Any) -> Iterator[str]:
        yield "   "


@pytest.fixture(autouse=True)
def _force_stub_gateway(monkeypatch: pytest.MonkeyPatch) -> Iterator[None]:
    monkeypatch.setenv("PM_AI_GATEWAY_MODE", "stub")
    get_settings.cache_clear()
    gateway_mod.get_ai_gateway.cache_clear()
    yield
    get_settings.cache_clear()
    gateway_mod.get_ai_gateway.cache_clear()


def _use_gateway(monkeypatch: pytest.MonkeyPatch, gateway: _FakeGateway) -> None:
    monkeypatch.setattr("app.services.doc_service.get_ai_gateway", lambda: gateway)


def _attach(client: TestClient, title: str) -> str:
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


def _events(body: str) -> List[Tuple[str, Dict[str, Any]]]:
    out: List[Tuple[str, Dict[str, Any]]] = []
    for block in body.strip().split("\n\n"):
        event = ""
        data = ""
        for line in block.splitlines():
            if line.startswith("event:"):
                event = line[len("event:") :].strip()
            if line.startswith("data:"):
                data = line[len("data:") :].strip()
        if event:
            out.append((event, json.loads(data)))
    return out


def _doc_messages(client: TestClient, need_id: str) -> List[Dict[str, Any]]:
    rows = client.get(f"/api/v1/needs/{need_id}/messages").json()["messages"]
    return [r for r in rows if r["role"] == "doc"]


def test_doc_stream_emits_tokens_gaps_done_and_persists(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    need_id = _attach_final(client, "Stream1")
    _use_gateway(monkeypatch, _FakeGateway())
    assert client.get(f"/api/v1/needs/{need_id}").json()["doc_ready"] is False

    res = client.post(f"/api/v1/needs/{need_id}/doc/stream")

    assert res.status_code == 200
    assert res.headers["content-type"].startswith("text/event-stream")
    events = _events(res.text)
    assert [name for name, _ in events] == ["token", "token", "gaps", "done"]
    deltas = [data["delta"] for name, data in events if name == "token"]
    assert "".join(deltas) == _full_stub_doc()
    assert events[2][1] == {
        "gaps": [{"code": "MISSING_ACCEPTANCE", "message": "缺验收标准", "ref": None}]
    }
    docs = _doc_messages(client, need_id)
    assert len(docs) == 1
    assert docs[0]["content"].strip() == _full_stub_doc().strip()
    assert docs[0]["meta"]["draft_version"] == 1
    assert docs[0]["meta"]["command"] == "gen_doc"
    assert events[3][1] == {"messageId": docs[0]["id"]}
    assert client.get(f"/api/v1/needs/{need_id}").json()["doc_ready"] is True


@pytest.mark.parametrize(
    "gateway",
    [_StreamFailsMidwayGateway(), _GapsFailsGateway(), _EmptyMarkdownGateway()],
    ids=["stream-error", "gaps-error", "empty-markdown"],
)
def test_doc_stream_failure_emits_single_error_and_keeps_state(
    client: TestClient, monkeypatch: pytest.MonkeyPatch, gateway: _FakeGateway
) -> None:
    need_id = _attach_final(client, "Stream2")
    _use_gateway(monkeypatch, gateway)
    before = client.get(f"/api/v1/needs/{need_id}").json()["doc_ready"]

    res = client.post(f"/api/v1/needs/{need_id}/doc/stream")

    assert res.status_code == 200
    events = _events(res.text)
    names = [name for name, _ in events]
    assert names.count("error") == 1
    assert names[-1] == "error"
    assert "gaps" not in names
    assert "done" not in names
    assert events[-1][1]["code"] == "DOC_GENERATION_FAILED"
    assert "secret-upstream-detail" not in res.text
    assert _doc_messages(client, need_id) == []
    assert client.get(f"/api/v1/needs/{need_id}").json()["doc_ready"] is before


def test_doc_stream_not_final_returns_400_without_streaming(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    need_id = _attach(client, "Stream3")
    client.post(f"/api/v1/needs/{need_id}/proto/generate")
    _use_gateway(monkeypatch, _FakeGateway())

    res = client.post(f"/api/v1/needs/{need_id}/doc/stream")

    assert res.status_code == 400
    assert res.json()["detail"] == "PROTO_NOT_FINAL"
    assert not res.headers["content-type"].startswith("text/event-stream")
    assert _doc_messages(client, need_id) == []
    assert client.get(f"/api/v1/needs/{need_id}").json()["doc_ready"] is False


def test_doc_stream_proto_missing_returns_404(client: TestClient) -> None:
    need_id = _attach(client, "Stream4")

    res = client.post(f"/api/v1/needs/{need_id}/doc/stream")

    assert res.status_code == 404
    assert res.json()["detail"] == "PROTO_NOT_FOUND"


def test_doc_stream_unknown_need_returns_404(client: TestClient) -> None:
    res = client.post("/api/v1/needs/nope/doc/stream")

    assert res.status_code == 404
    assert res.json()["detail"] == "NEED_NOT_FOUND"
