from __future__ import annotations

import math

from app.agents.gateway import AiGatewayAdapter
from app.config import Settings


def test_stub_embed_is_deterministic_and_dim() -> None:
    gateway = AiGatewayAdapter(
        Settings(pm_ai_gateway_mode="stub", pm_ai_embed_dim=16)
    )
    first = gateway.embed(["验证码频控"])
    second = gateway.embed(["验证码频控"])
    assert first == second
    assert len(first[0]) == 16
    assert abs(math.sqrt(sum(x * x for x in first[0])) - 1.0) < 1e-5


def test_stub_rerank_prefers_overlap() -> None:
    gateway = AiGatewayAdapter(Settings(pm_ai_gateway_mode="stub"))
    order = gateway.rerank("验证码 频控", ["无关天气", "短信验证码频控 10 次"])
    assert order[0]["index"] == 1
