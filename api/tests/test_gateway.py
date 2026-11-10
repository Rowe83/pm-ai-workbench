from __future__ import annotations

from fastapi.testclient import TestClient

from app.agents.gateway import AiGatewayAdapter, AiGatewayError
from app.config import Settings


def test_stub_chat_is_deterministic() -> None:
    gateway = AiGatewayAdapter(
        Settings(
            pm_ai_gateway_mode="stub",
            pm_ai_gateway_model="stub-model",
        )
    )
    first = gateway.chat([{"role": "user", "content": "hello"}])
    second = gateway.chat([{"role": "user", "content": "hello"}])
    assert first["choices"][0]["message"]["content"] == "[stub:stub-model] hello"
    assert first == second


def test_stub_ping() -> None:
    gateway = AiGatewayAdapter(
        Settings(pm_ai_gateway_mode="stub", pm_ai_gateway_model="ping-model")
    )
    result = gateway.ping()
    assert result["ok"] is True
    assert result["mode"] == "stub"
    assert result["model"] == "ping-model"
    assert "ping" in result["detail"]


def test_live_requires_base_url() -> None:
    gateway = AiGatewayAdapter(
        Settings(
            pm_ai_gateway_mode="live",
            pm_ai_gateway_base_url="",
            pm_ai_gateway_model="gpt-test",
        )
    )
    try:
        gateway.ping()
        assert False, "expected AiGatewayError"
    except AiGatewayError as exc:
        assert exc.code == "GATEWAY_NOT_CONFIGURED"


def test_ai_status_and_ping_endpoints(
    client: TestClient, monkeypatch
) -> None:
    monkeypatch.setenv("PM_AI_GATEWAY_MODE", "stub")
    monkeypatch.setenv("PM_AI_GATEWAY_MODEL", "endpoint-stub")
    from app.agents import gateway as gateway_mod
    from app.config import get_settings

    get_settings.cache_clear()
    gateway_mod.get_ai_gateway.cache_clear()

    status = client.get("/api/v1/ai/status")
    assert status.status_code == 200
    body = status.json()
    assert body["mode"] == "stub"
    assert body["model"] == "endpoint-stub"
    assert "api_key" not in body

    ping = client.post("/api/v1/ai/ping")
    assert ping.status_code == 200
    payload = ping.json()
    assert payload["ok"] is True
    assert payload["mode"] == "stub"
