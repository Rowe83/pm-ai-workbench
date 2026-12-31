"""Dedicated discussion & requirement clarification executor with RAG support."""
from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from sqlalchemy.orm import Session

from app.services.library_query import filter_items

_PROMPT_PATH = (
    Path(__file__).resolve().parents[4]
    / "services/ai_engine/prompts/studio_discuss/system.md"
)


def retrieve_knowledge(
    db: Session | None,
    biz_code: str | None,
    query: str,
    *,
    limit: int = 4,
) -> list[dict[str, str]]:
    """Retrieve published knowledge items scoped to the authorized biz line."""
    if db is None or not biz_code:
        return []
    try:
        stmt = filter_items(db, kb=biz_code, q=(query or "").strip()[:60]).limit(limit)
        rows = list(db.scalars(stmt))
        if not rows:
            stmt = filter_items(db, kb=biz_code).limit(limit)
            rows = list(db.scalars(stmt))
        snippets: list[dict[str, str]] = []
        for item in rows:
            excerpt = (item.summary or item.body_md or "").strip()[:400]
            if not excerpt:
                continue
            snippets.append(
                {
                    "id": str(item.id),
                    "title": item.title,
                    "excerpt": excerpt,
                }
            )
        return snippets
    except Exception:
        return []


def run_discuss(
    gateway: Any,
    context: dict[str, Any],
    plan: dict[str, Any],
    text: str,
    *,
    knowledge_snippets: list[dict[str, str]] | None = None,
) -> str:
    """Generate a grounded discussion or structured clarification response."""
    system_prompt = _PROMPT_PATH.read_text(encoding="utf-8")
    recent = [
        {"role": m["role"], "content": m["content"]}
        for m in context.get("recentMessages", [])[-10:]
        if m.get("role") in {"user", "assistant"} and m.get("content")
    ]
    brief = {
        "intent": plan.get("intent", "discuss"),
        "user_input": text,
        "confirmed_rules": [
            f.get("text", "") for f in context.get("facts", []) if isinstance(f, dict) and f.get("text")
        ],
        "pending_items": list(context.get("pending", [])),
        "rejected_items": list(context.get("rejected", [])),
        "planner_hint": plan.get("question") or plan.get("reason") or "",
        "knowledge_references": knowledge_snippets or [],
    }
    messages = [
        {"role": "system", "content": system_prompt},
        *recent[:-1],
        {"role": "user", "content": json.dumps(brief, ensure_ascii=False)},
    ]
    response = gateway.chat(messages, temperature=0.3, max_tokens=2000)
    choices = response.get("choices") or []
    content = choices[0].get("message", {}).get("content") if choices else response.get("content")
    answer = (content or "").strip()
    if answer:
        return answer
    return plan.get("question") or "请补充一下你的业务背景和期望目标，我来帮你一起梳理。"
