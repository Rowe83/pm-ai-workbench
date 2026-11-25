from __future__ import annotations

import json
import textwrap
from functools import lru_cache
from pathlib import Path
from typing import Any, List, Mapping

from app.agents.gateway import AiGatewayAdapter
from app.agents.proto_fixture import build_stub_document
from app.config import get_settings

_REPO_ROOT = Path(__file__).resolve().parents[3]
PROTO_GENERATE_PROMPT_PATH = (
    _REPO_ROOT / "services" / "ai_engine" / "prompts" / "proto_generate.yaml"
)

_REQUIRED_KEYS = frozenset(
    {"needId", "version", "status", "pages", "elements"}
)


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
            raise ValueError("proto prompt: `system` must be a block scalar")
        block: List[str] = []
        for body in lines[index + 1 :]:
            if body.strip() and not body[0].isspace():
                break
            block.append(body)
        system = textwrap.dedent("\n".join(block)).strip()
        if system:
            return system
        break
    raise ValueError("proto prompt: missing non-empty `system` field")


@lru_cache(maxsize=1)
def load_proto_system_prompt() -> str:
    raw = PROTO_GENERATE_PROMPT_PATH.read_text(encoding="utf-8")
    return _parse_system_block(raw)


def _validate_document(doc: Mapping[str, Any], *, need_id: str) -> dict[str, Any]:
    missing = _REQUIRED_KEYS - set(doc.keys())
    if missing:
        raise ValueError(f"missing keys: {sorted(missing)}")
    if str(doc.get("needId")) != need_id:
        raise ValueError("needId mismatch")
    if not isinstance(doc.get("pages"), list) or not doc["pages"]:
        raise ValueError("pages must be non-empty list")
    if not isinstance(doc.get("elements"), list):
        raise ValueError("elements must be a list")
    return dict(doc)


class ProtoAgent:
    def __init__(self, gateway: AiGatewayAdapter | None = None) -> None:
        self.gateway = gateway
        self._settings = get_settings()

    def _gateway(self) -> AiGatewayAdapter:
        if self.gateway is not None:
            return self.gateway
        from app.agents.gateway import get_ai_gateway

        return get_ai_gateway()

    def generate(
        self,
        *,
        need_id: str,
        version: int,
        decided: list[Any],
    ) -> dict[str, Any]:
        mode = (self._settings.pm_ai_gateway_mode or "stub").strip().lower()
        if mode == "stub":
            return build_stub_document(need_id, version)

        gateway = self._gateway()
        system = load_proto_system_prompt()
        context = json.dumps(
            {"needId": need_id, "version": version, "decided": decided},
            ensure_ascii=False,
        )
        messages = [
            {"role": "system", "content": system},
            {"role": "user", "content": context},
        ]
        # chat() defaults to 512 tokens which truncates ProtoDocument JSON.
        max_tokens = max(int(self._settings.pm_ai_chat_max_tokens or 4096), 2048)
        last_error: Exception | None = None
        for attempt in range(3):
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
                # Service owns needId/version/status; coerce so minor model drift still validates.
                parsed["needId"] = need_id
                parsed["version"] = version
                parsed["status"] = "explore"
                return _validate_document(parsed, need_id=need_id)
            except (json.JSONDecodeError, ValueError, KeyError, TypeError) as exc:
                last_error = exc
                if attempt < 2:
                    messages = messages + [
                        {
                            "role": "user",
                            "content": (
                                f"上一输出无效 ({exc!s})，请只输出符合 "
                                "ProtoDocument 的精简 JSON（1–2 页、少量元素），"
                                "不要 markdown。"
                            ),
                        }
                    ]
        assert last_error is not None
        raise last_error