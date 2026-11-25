from __future__ import annotations

import json
import textwrap
from functools import lru_cache
from pathlib import Path
from typing import Any, Dict, List, Mapping, Optional

from app.agents.gateway import AiGatewayAdapter
from app.config import get_settings

_REPO_ROOT = Path(__file__).resolve().parents[3]
PROTO_PATCH_PROMPT_PATH = (
    _REPO_ROOT / "services" / "ai_engine" / "prompts" / "proto_patch.yaml"
)

STUB_ASSISTANT_TEXT = "已按你的描述调整了焦点元素样式。"
STUB_CHANGE_TEXT = "AI 调整了元素样式"
STUB_BACKGROUND = "#25a97a"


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
            raise ValueError("proto_patch prompt: `system` must be a block scalar")
        block: List[str] = []
        for body in lines[index + 1 :]:
            if body.strip() and not body[0].isspace():
                break
            block.append(body)
        system = textwrap.dedent("\n".join(block)).strip()
        if system:
            return system
        break
    raise ValueError("proto_patch prompt: missing non-empty `system` field")


@lru_cache(maxsize=1)
def load_proto_patch_system_prompt() -> str:
    raw = PROTO_PATCH_PROMPT_PATH.read_text(encoding="utf-8")
    return _parse_system_block(raw)


def _elements(document: Mapping[str, Any]) -> List[dict[str, Any]]:
    raw = document.get("elements")
    if not isinstance(raw, list):
        return []
    return [item for item in raw if isinstance(item, dict) and item.get("id")]


def _resolve_target_id(
    document: Mapping[str, Any],
    *,
    focus_element_id: Optional[str],
    page_id: Optional[str],
) -> Optional[str]:
    elements = _elements(document)
    if not elements:
        return None
    if focus_element_id:
        for item in elements:
            if item.get("id") == focus_element_id:
                return str(focus_element_id)
    if page_id:
        for item in elements:
            if item.get("pageId") == page_id:
                return str(item["id"])
    return str(elements[0]["id"])


def _validate_agent_out(raw: Mapping[str, Any]) -> dict[str, Any]:
    if "props_patch" not in raw or "change_text" not in raw or "assistant_text" not in raw:
        raise ValueError("missing props_patch/change_text/assistant_text")
    props_patch = raw.get("props_patch")
    if not isinstance(props_patch, dict):
        raise ValueError("props_patch must be object")
    return {
        "props_patch": props_patch,
        "change_text": str(raw.get("change_text") or ""),
        "assistant_text": str(raw.get("assistant_text") or ""),
    }


class ProtoPatchAgent:
    def __init__(self, gateway: Optional[AiGatewayAdapter] = None) -> None:
        self.gateway = gateway
        self._settings = get_settings()

    def _gateway(self) -> AiGatewayAdapter:
        if self.gateway is not None:
            return self.gateway
        from app.agents.gateway import get_ai_gateway

        return get_ai_gateway()

    def patch(
        self,
        *,
        document: Mapping[str, Any],
        message: str,
        focus_element_id: Optional[str] = None,
        page_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        mode = (self._settings.pm_ai_gateway_mode or "stub").strip().lower()
        if mode == "stub":
            target_id = _resolve_target_id(
                document,
                focus_element_id=focus_element_id,
                page_id=page_id,
            )
            if target_id is None:
                return {
                    "props_patch": {},
                    "change_text": STUB_CHANGE_TEXT,
                    "assistant_text": STUB_ASSISTANT_TEXT,
                }
            return {
                "props_patch": {target_id: {"background": STUB_BACKGROUND}},
                "change_text": STUB_CHANGE_TEXT,
                "assistant_text": STUB_ASSISTANT_TEXT,
            }

        gateway = self._gateway()
        system = load_proto_patch_system_prompt()
        context = json.dumps(
            {
                "message": message,
                "focusElementId": focus_element_id,
                "pageId": page_id,
                "document": document,
            },
            ensure_ascii=False,
        )
        messages = [
            {"role": "system", "content": system},
            {"role": "user", "content": context},
        ]
        max_tokens = max(int(self._settings.pm_ai_chat_max_tokens or 2048), 1024)
        last_error: Optional[Exception] = None
        for attempt in range(2):
            try:
                reply = gateway.chat(messages, max_tokens=max_tokens)
                text = (
                    reply.get("choices", [{}])[0]
                    .get("message", {})
                    .get("content", "")
                ).strip()
                if text.startswith("```"):
                    text = text.split("\n", 1)[-1].rsplit("```", 1)[0].strip()
                parsed = json.loads(text)
                if not isinstance(parsed, dict):
                    raise ValueError("expected JSON object")
                return _validate_agent_out(parsed)
            except (json.JSONDecodeError, ValueError, KeyError, TypeError) as exc:
                last_error = exc
                if attempt < 1:
                    messages = messages + [
                        {
                            "role": "user",
                            "content": (
                                f"上一输出无效 ({exc!s})，请只输出 "
                                '{"props_patch":{},"change_text":"","assistant_text":""} '
                                "形式的 JSON，不要 markdown。"
                            ),
                        }
                    ]
        assert last_error is not None
        raise last_error
