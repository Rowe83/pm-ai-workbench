from __future__ import annotations

import pytest

from app.agents import gateway as gateway_mod
from app.agents.gateway import get_ai_gateway
from app.config import get_settings
from app.services.library_summarize import summarize_library_body


@pytest.fixture(autouse=True)
def _force_stub_gateway(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("PM_AI_GATEWAY_MODE", "stub")
    get_settings.cache_clear()
    gateway_mod.get_ai_gateway.cache_clear()
    yield
    get_settings.cache_clear()
    gateway_mod.get_ai_gateway.cache_clear()


def test_summarize_falls_back_on_stub_non_json() -> None:
    body = "这是一段关于验证码频控的说明。" * 3
    summary, keywords = summarize_library_body(body)
    assert summary
    assert len(summary) <= 180
    assert keywords == []
    # Ensure gateway is stub so this path is deterministic.
    assert get_ai_gateway().mode == "stub"
