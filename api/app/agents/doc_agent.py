"""DocAgent — drafts a markdown requirement doc and a gaps list.

System prompts live in `services/ai_engine/prompts/doc_draft.yaml` and
`doc_gaps.yaml` (never hard-coded here). All model calls go through the
injected `AiGatewayAdapter`.
"""

from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path
from typing import Any, Callable, Dict, Iterator, List, Optional

from pydantic import TypeAdapter, ValidationError

from app.agents.prompt_loader import load_system_prompt
from app.config import get_settings
from app.schemas.doc import DocAgentInput, Gap

# api/app/agents/doc_agent.py -> parents[3] is the repository root
_REPO_ROOT = Path(__file__).resolve().parents[3]
DOC_DRAFT_PROMPT_PATH = _REPO_ROOT / "services" / "ai_engine" / "prompts" / "doc_draft.yaml"
DOC_GAPS_PROMPT_PATH = _REPO_ROOT / "services" / "ai_engine" / "prompts" / "doc_gaps.yaml"
_GAPS_ADAPTER = TypeAdapter(List[Gap])
# Codes the model may emit; NO_DECISION_LINK / GENERATION_FAILED are set by code only.
_MODEL_GAP_CODES = frozenset({"MISSING_ACCEPTANCE", "UNCLEAR_SCOPE"})

__all__ = ["DocAgent", "DocAgentInput", "Gap"]


@lru_cache(maxsize=1)
def _draft_system() -> str:
    return load_system_prompt(DOC_DRAFT_PROMPT_PATH)


@lru_cache(maxsize=1)
def _gaps_system() -> str:
    return load_system_prompt(DOC_GAPS_PROMPT_PATH)


def _context_block(inp: DocAgentInput) -> str:
    decision = json.dumps(inp.decision or {}, ensure_ascii=False)
    document = json.dumps(inp.document, ensure_ascii=False)
    return f"决策摘要：{decision}\n原型文档：{document}"


class DocAgent:
    @staticmethod
    def build_draft_messages(inp: DocAgentInput) -> List[Dict[str, str]]:
        return [
            {"role": "system", "content": _draft_system()},
            {"role": "user", "content": _context_block(inp)},
        ]

    @staticmethod
    def iter_markdown(gateway: Any, inp: DocAgentInput) -> Iterator[str]:
        max_tokens = get_settings().pm_ai_chat_max_tokens
        yield from gateway.chat_stream(
            DocAgent.build_draft_messages(inp), max_tokens=max_tokens
        )

    @staticmethod
    def stream_markdown(
        gateway: Any,
        inp: DocAgentInput,
        on_delta: Optional[Callable[[str], None]] = None,
    ) -> str:
        parts: List[str] = []
        for delta in DocAgent.iter_markdown(gateway, inp):
            parts.append(delta)
            if on_delta is not None:
                on_delta(delta)
        return "".join(parts).strip()

    @staticmethod
    def generate_gaps(gateway: Any, inp: DocAgentInput, markdown: str) -> List[Gap]:
        messages: List[Dict[str, str]] = [
            {"role": "system", "content": _gaps_system()},
            {"role": "user", "content": markdown},
        ]
        gaps: List[Gap] = []
        last_error: Optional[str] = None
        for _attempt in range(2):
            try:
                reply = gateway.chat(
                    messages, max_tokens=get_settings().pm_ai_chat_max_tokens
                )
                text = (
                    reply.get("choices", [{}])[0].get("message", {}).get("content", "")
                ).strip()
                if text.startswith("```"):
                    text = text.split("\n", 1)[-1].rsplit("```", 1)[0].strip()
                parsed = _GAPS_ADAPTER.validate_json(text)
                gaps = [g for g in parsed if g.code in _MODEL_GAP_CODES]
                last_error = None
                break
            except (json.JSONDecodeError, ValidationError, ValueError) as exc:
                last_error = str(exc)
                messages = messages + [
                    {"role": "assistant", "content": text},
                    {
                        "role": "user",
                        "content": "上一输出无效，请只输出 JSON 数组，不要其他文字。",
                    },
                ]
        if last_error is not None:
            gaps = [Gap(code="GENERATION_FAILED", message="缺口分析失败，请稍后重试")]
        if inp.decision is None and not any(g.code == "NO_DECISION_LINK" for g in gaps):
            gaps.append(
                Gap(code="NO_DECISION_LINK", message="未关联决策，无法核对结论依据")
            )
        return gaps
