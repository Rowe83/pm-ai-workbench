"""ThinkAgent (solo) — thin wrapper over AiGatewayAdapter.chat_stream.

The system prompt lives in `services/ai_engine/prompts/think_solo_turn.yaml`
(never hard-coded here). Only the `system: |` block scalar is needed, so a
tiny stdlib loader is used instead of adding a YAML dependency.
"""

from __future__ import annotations

import textwrap
from functools import lru_cache
from pathlib import Path
from typing import Dict, Iterator, List, Mapping, Optional

from app.agents.gateway import AiGatewayAdapter
from app.config import get_settings

# api/app/agents/think_agent.py -> parents[3] is the repository root
_REPO_ROOT = Path(__file__).resolve().parents[3]
THINK_SOLO_PROMPT_PATH = (
    _REPO_ROOT / "services" / "ai_engine" / "prompts" / "think_solo_turn.yaml"
)
_HISTORY_ROLES = frozenset({"user", "assistant"})


def _parse_system_block(text: str) -> str:
    lines = text.splitlines()
    for index, line in enumerate(lines):
        if not line.startswith("system:"):
            continue
        header = line[len("system:") :].strip()
        if header not in ("|", "|-", "|+", ">", ">-", ">+"):
            inline = header.strip("\"'")
            if inline:
                return inline
            raise ValueError("think prompt: `system` must be a block scalar")
        block: List[str] = []
        for body in lines[index + 1 :]:
            if body.strip() and not body[0].isspace():
                break
            block.append(body)
        system = textwrap.dedent("\n".join(block)).strip()
        if system:
            return system
        break
    raise ValueError("think prompt: missing non-empty `system` field")


@lru_cache(maxsize=1)
def load_think_system_prompt() -> str:
    return _parse_system_block(THINK_SOLO_PROMPT_PATH.read_text(encoding="utf-8"))


class ThinkAgent:
    """Solo think turn: system + history + current user -> streamed deltas."""

    @staticmethod
    def build_messages(
        history: List[Mapping[str, str]],
        user_text: str,
        context_block: Optional[str] = None,
    ) -> List[Dict[str, str]]:
        messages: List[Dict[str, str]] = [
            {"role": "system", "content": load_think_system_prompt()}
        ]
        if context_block:
            messages.append({"role": "system", "content": context_block})
        for item in history:
            role = item.get("role", "")
            if role in _HISTORY_ROLES:
                messages.append({"role": role, "content": item.get("content", "")})
        messages.append({"role": "user", "content": user_text})
        return messages

    @staticmethod
    def turn_stream(
        gateway: AiGatewayAdapter,
        history: List[Mapping[str, str]],
        user_text: str,
        context_block: Optional[str] = None,
    ) -> Iterator[str]:
        messages = ThinkAgent.build_messages(
            history, user_text, context_block=context_block
        )
        max_tokens = get_settings().pm_ai_chat_max_tokens
        yield from gateway.chat_stream(messages, max_tokens=max_tokens)
