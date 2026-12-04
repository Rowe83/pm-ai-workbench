"""Generate library item summary + keywords via AiGatewayAdapter."""

from __future__ import annotations

import json
import re
from functools import lru_cache
from pathlib import Path
from typing import List, Tuple

from app.agents.gateway import AiGatewayError, get_ai_gateway
from app.agents.prompt_loader import load_system_prompt

# api/app/services/library_summarize.py -> parents[3] is the repository root
_REPO_ROOT = Path(__file__).resolve().parents[3]
_PROMPT_PATH = _REPO_ROOT / "services" / "ai_engine" / "prompts" / "library_summarize.yaml"
_SUMMARY_MAX = 180
_KEYWORD_MAX = 8
_BODY_MAX_CHARS = 6000
_JSON_RE = re.compile(r"\{.*\}", re.DOTALL)


@lru_cache(maxsize=1)
def _system_prompt() -> str:
    return load_system_prompt(_PROMPT_PATH)


def _fallback(body_text: str) -> Tuple[str, List[str]]:
    text = (body_text or "").strip()
    return text[:_SUMMARY_MAX], []


def _parse_payload(raw: str) -> Tuple[str, List[str]] | None:
    text = (raw or "").strip()
    if not text:
        return None
    if text.startswith("```"):
        text = re.sub(r"^```(?:json)?\s*", "", text)
        text = re.sub(r"\s*```$", "", text)
    match = _JSON_RE.search(text)
    if not match:
        return None
    try:
        data = json.loads(match.group(0))
    except json.JSONDecodeError:
        return None
    if not isinstance(data, dict):
        return None
    summary = str(data.get("summary") or "").strip()[:_SUMMARY_MAX]
    keywords_raw = data.get("keywords") or []
    keywords: List[str] = []
    if isinstance(keywords_raw, list):
        for item in keywords_raw:
            value = str(item).strip()
            if value and value not in keywords:
                keywords.append(value)
            if len(keywords) >= _KEYWORD_MAX:
                break
    if not summary:
        return None
    return summary, keywords


def summarize_library_body(body_text: str) -> Tuple[str, List[str]]:
    body = (body_text or "").strip()
    if not body:
        return "", []

    gateway = get_ai_gateway()
    messages = [
        {"role": "system", "content": _system_prompt()},
        {
            "role": "user",
            "content": f"文档正文：\n{body[:_BODY_MAX_CHARS]}",
        },
    ]
    try:
        reply = gateway.chat(messages, temperature=0.1, max_tokens=400)
        content = (
            reply.get("choices", [{}])[0]
            .get("message", {})
            .get("content", "")
        )
        parsed = _parse_payload(content if isinstance(content, str) else "")
        if parsed is not None:
            return parsed
    except (AiGatewayError, KeyError, IndexError, TypeError):
        pass
    return _fallback(body)
