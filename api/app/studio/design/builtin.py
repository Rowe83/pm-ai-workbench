"""Built-in LLM-backed self-contained HTML prototype generator.

Calls the workbench's own AiGatewayAdapter directly, reusing validate_html
security checks and inspect_html structure extraction.
"""
from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any, Callable

from .html_utils import DesignError, validate_html

_PROMPT_PATH = (
    Path(__file__).resolve().parents[4]
    / "services/ai_engine/prompts/studio_prototype/system.md"
)
_CODE_FENCE_RE = re.compile(r"```(?:html|HTML)?\s*(.*?)```", re.DOTALL)
_HTML_DOC_RE = re.compile(r"(?:<!doctype\s+html[^>]*>\s*)?<html\b.*?</html>", re.IGNORECASE | re.DOTALL)
# 截断重写轮的 token 上限天花板（deepseek-flash 输出上限 393216，取安全值）
_RETRY_TOKEN_CEILING = 32768


def extract_html(raw: str) -> str:
    """Extract a single HTML document from model output (stripping markdown fences)."""
    text = (raw or "").strip()
    if not text:
        return ""
    fence = _CODE_FENCE_RE.search(text)
    if fence:
        candidate = fence.group(1).strip()
        if "<html" in candidate.lower():
            text = candidate
    match = _HTML_DOC_RE.search(text)
    if match:
        doc = match.group(0).strip()
        if not doc.lower().startswith("<!doctype"):
            doc = "<!DOCTYPE html>\n" + doc
        return doc
    return text


class BuiltinPrototypeGenerator:
    """Direct-to-LLM single-file interactive HTML prototype generator."""

    def __init__(
        self,
        gateway: Any,
        *,
        model: str | None = None,
        max_tokens: int = 8192,
        max_bytes: int = 5 * 1024 * 1024,
    ):
        self.gateway = gateway
        self.model = (model or "").strip() or None
        self.max_tokens = max_tokens
        self.max_bytes = max_bytes

    def _call_model(
        self, messages: list[dict[str, str]], *, max_tokens: int | None = None
    ) -> tuple[str, str]:
        """调用网关，返回 (内容, finish_reason)。

        finish_reason=="length" 表示输出被截断，调用方必须据此升级重试
        上限或换策略，不能把半截 HTML 当完整原型。
        """
        kwargs: dict[str, Any] = {
            "temperature": 0.25,
            "max_tokens": max_tokens or self.max_tokens,
        }
        if self.model:
            kwargs["model"] = self.model
        response = self.gateway.chat(messages, **kwargs)
        choices = response.get("choices") or []
        if choices:
            content = (choices[0].get("message", {}).get("content") or "").strip()
            finish = (choices[0].get("finish_reason") or "stop") or "stop"
            return content, finish
        return (response.get("content") or "").strip(), "stop"

    def generate(
        self,
        brief: str,
        *,
        facts: list[dict[str, Any]] | None = None,
        pending: list[str] | None = None,
        previous_html: str | None = None,
        knowledge_snippets: list[dict[str, str]] | None = None,
        on_progress: Callable[[str, str], None] | None = None,
        is_canceled: Callable[[], bool] | None = None,
    ) -> tuple[bytes, str, dict[str, Any]]:
        if is_canceled and is_canceled():
            raise DesignError("CANCELED")

        system_prompt = _PROMPT_PATH.read_text(encoding="utf-8")
        payload: dict[str, Any] = {
            "request": brief,
            "confirmed_rules": [
                f.get("text", "") for f in (facts or []) if isinstance(f, dict) and f.get("text")
            ],
            "pending_items": list(pending or []),
            "mode": "revise" if previous_html else "create",
        }
        if knowledge_snippets:
            payload["knowledge_references"] = knowledge_snippets[:4]
        if previous_html:
            payload["previous_html"] = previous_html

        messages = [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": json.dumps(payload, ensure_ascii=False)},
        ]

        if on_progress:
            on_progress(
                "running",
                "正在基于上一版续改交互原型" if previous_html else "正在调用大模型生成交互原型",
            )

        raw, finish_reason = self._call_model(messages)
        if is_canceled and is_canceled():
            raise DesignError("CANCELED")

        html_text = extract_html(raw)
        html_bytes = html_text.encode("utf-8")

        if on_progress:
            on_progress("validating", "正在校验原型自包含与安全性")

        try:
            validate_html(html_bytes, "0", self.max_bytes)
        except DesignError as first_err:
            if is_canceled and is_canceled():
                raise DesignError("CANCELED") from first_err
            truncated = finish_reason == "length"
            if truncated:
                retry_tokens = min(self.max_tokens * 4, _RETRY_TOKEN_CEILING)
                if on_progress:
                    on_progress(
                        "running",
                        "原型较长被截断，正在放宽长度上限重新生成",
                    )
                repair_instruction = (
                    "上一轮输出因长度上限被截断，未形成完整文档。"
                    "请重新输出完整的单文件 HTML5 文档：保持既有功能与视觉要求，"
                    "可适当精简注释与重复样式，确保以 <!DOCTYPE html> 开头、</html> 结尾。"
                )
            else:
                retry_tokens = self.max_tokens
                if on_progress:
                    on_progress("running", "检测到格式或外链问题，正在自动修复原型")
                repair_instruction = (
                    f"上一轮输出未通过安全与结构校验（错误码：{first_err.code}）。"
                    "请重新输出一个完整的单文件 HTML5 文档：必须以 <!DOCTYPE html> 开头、</html> 结尾，"
                    "严禁任何外部 URL（http/https 的 src/href/action/srcset），严禁 iframe/object/embed/base 标签。"
                )
            repair_messages = messages + [
                {"role": "assistant", "content": raw[:4000]},
                {"role": "user", "content": repair_instruction},
            ]
            repaired_raw, _ = self._call_model(
                repair_messages, max_tokens=retry_tokens
            )
            if is_canceled and is_canceled():
                raise DesignError("CANCELED") from first_err
            html_bytes = extract_html(repaired_raw).encode("utf-8")
            validate_html(html_bytes, "0", self.max_bytes)

        manifest = {
            "engine": "builtin",
            "entry": "index.html",
            "model": self.model or getattr(self.gateway, "model", "default"),
            "mode": "revise" if previous_html else "create",
        }
        return html_bytes, "index.html", manifest
