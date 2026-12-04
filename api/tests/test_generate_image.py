from __future__ import annotations

from app.agents.gateway import AiGatewayAdapter, AiGatewayError
from app.config import Settings


def test_stub_generate_image_returns_png() -> None:
    gateway = AiGatewayAdapter(
        Settings(
            pm_ai_gateway_mode="stub",
            pm_ai_gateway_model="stub-model",
        )
    )
    data = gateway.generate_image("login screen wireframe")
    assert data.startswith(b"\x89PNG\r\n\x1a\n")
    assert len(data) > 8


def test_live_image_without_config_falls_back_to_placeholder() -> None:
    gateway = AiGatewayAdapter(
        Settings(
            pm_ai_gateway_mode="live",
            pm_ai_gateway_base_url="http://example.invalid",
            pm_ai_gateway_model="gpt-test",
            pm_ai_image_base_url="",
            pm_ai_image_model="",
        )
    )
    data = gateway.generate_image("dashboard")
    assert data.startswith(b"\x89PNG\r\n\x1a\n")


def test_empty_prompt_raises() -> None:
    gateway = AiGatewayAdapter(Settings(pm_ai_gateway_mode="stub"))
    try:
        gateway.generate_image("   ")
        assert False, "expected AiGatewayError"
    except AiGatewayError as exc:
        assert exc.code == "EMPTY_PROMPT"