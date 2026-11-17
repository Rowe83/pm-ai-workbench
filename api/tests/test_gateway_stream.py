from __future__ import annotations

import pytest

from app.agents.gateway import AiGatewayAdapter, AiGatewayError
from app.config import Settings


def _stub_gateway() -> AiGatewayAdapter:
    return AiGatewayAdapter(
        Settings(pm_ai_gateway_mode="stub", pm_ai_gateway_model="stub-model")
    )


def test_stub_chat_stream_chunks_concatenate() -> None:
    gateway = _stub_gateway()
    messages = [{"role": "user", "content": "请帮我澄清这个需求的目标和约束条件"}]
    chunks = list(gateway.chat_stream(messages))
    assert len(chunks) >= 2
    assert all(chunk for chunk in chunks)
    expected = gateway.chat(messages)["choices"][0]["message"]["content"]
    assert "".join(chunks) == expected


def test_stub_chat_stream_empty_messages_raises() -> None:
    gateway = _stub_gateway()
    with pytest.raises(AiGatewayError) as exc_info:
        list(gateway.chat_stream([]))
    assert exc_info.value.code == "EMPTY_MESSAGES"


def test_live_chat_stream_parses_sse_deltas(monkeypatch: pytest.MonkeyPatch) -> None:
    import httpx

    body = (
        'data: {"choices":[{"delta":{"role":"assistant"}}]}\n\n'
        'data: {"choices":[{"delta":{"content":"你好"}}]}\n\n'
        ": keepalive\n\n"
        'data: {"choices":[{"delta":{"content":"世界"}}]}\n\n'
        "data: [DONE]\n\n"
    )

    def handler(request: httpx.Request) -> httpx.Response:
        assert request.url.path == "/v1/chat/completions"
        assert b'"stream":true' in request.content.replace(b" ", b"")
        return httpx.Response(200, text=body)

    real_client = httpx.Client
    monkeypatch.setattr(
        httpx,
        "Client",
        lambda **kw: real_client(transport=httpx.MockTransport(handler), **kw),
    )
    gateway = AiGatewayAdapter(
        Settings(
            pm_ai_gateway_mode="live",
            pm_ai_gateway_base_url="http://gw.test",
            pm_ai_gateway_model="m",
        )
    )
    chunks = list(gateway.chat_stream([{"role": "user", "content": "hi"}]))
    assert chunks == ["你好", "世界"]


def test_live_chat_stream_http_error_maps(monkeypatch: pytest.MonkeyPatch) -> None:
    import httpx

    real_client = httpx.Client
    monkeypatch.setattr(
        httpx,
        "Client",
        lambda **kw: real_client(
            transport=httpx.MockTransport(lambda r: httpx.Response(429, text="slow")),
            **kw,
        ),
    )
    gateway = AiGatewayAdapter(
        Settings(
            pm_ai_gateway_mode="live",
            pm_ai_gateway_base_url="http://gw.test",
            pm_ai_gateway_model="m",
        )
    )
    with pytest.raises(AiGatewayError) as exc_info:
        list(gateway.chat_stream([{"role": "user", "content": "hi"}]))
    assert exc_info.value.code == "GATEWAY_HTTP"
