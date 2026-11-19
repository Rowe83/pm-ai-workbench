from __future__ import annotations

from typing import Dict, Iterator, List

from app.agents.gateway import AiGatewayAdapter
from app.agents.think_agent import ThinkAgent, load_think_system_prompt


def test_system_prompt_loaded_from_yaml() -> None:
    system = load_think_system_prompt()
    assert "产品经理" in system
    assert "system:" not in system


def test_build_messages_order_and_filters_history() -> None:
    history = [
        {"role": "system", "content": "ignored"},
        {"role": "user", "content": "u1"},
        {"role": "assistant", "content": "a1"},
    ]
    messages = ThinkAgent.build_messages(history, "u2")
    assert [m["role"] for m in messages] == ["system", "user", "assistant", "user"]
    assert messages[0]["content"] == load_think_system_prompt()
    assert messages[-1]["content"] == "u2"


def test_turn_stream_uses_gateway_chat_stream() -> None:
    seen: List[List[Dict[str, str]]] = []
    seen_kwargs: List[dict] = []

    class FakeGateway(AiGatewayAdapter):
        def chat_stream(self, messages, **kwargs) -> Iterator[str]:  # type: ignore[override]
            seen.append(messages)
            seen_kwargs.append(kwargs)
            yield "he"
            yield "llo"

    deltas = list(ThinkAgent.turn_stream(FakeGateway(), [], "hi"))
    assert "".join(deltas) == "hello"
    assert seen[0][-1] == {"role": "user", "content": "hi"}
    assert seen_kwargs[0].get("max_tokens", 0) >= 1024
