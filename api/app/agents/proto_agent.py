from __future__ import annotations

import json
import textwrap
from functools import lru_cache
from pathlib import Path
from typing import Any, List

from app.agents.gateway import AiGatewayAdapter
from app.agents.json_extract import extract_json_object
from app.agents.proto_fixture import build_stub_document
from app.agents.proto_validate import validate_generated_document
from app.config import get_settings

_REPO_ROOT = Path(__file__).resolve().parents[3]
PROTO_GENERATE_PROMPT_PATH = (
    _REPO_ROOT / "services" / "ai_engine" / "prompts" / "proto_generate.yaml"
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
        layout_intent: str = "h5",
    ) -> dict[str, Any]:
        intent = (layout_intent or "h5").strip().lower()
        mode = (self._settings.pm_ai_gateway_mode or "stub").strip().lower()
        if mode == "stub":
            doc = build_stub_document(need_id, version, layout_intent=intent)
            return validate_generated_document(
                doc, need_id=need_id, layout_intent=intent
            )

        gateway = self._gateway()
        system = load_proto_system_prompt()
        context = json.dumps(
            {
                "needId": need_id,
                "version": version,
                "layoutIntent": intent,
                "decided": decided,
            },
            ensure_ascii=False,
        )
        messages = [
            {"role": "system", "content": system},
            {"role": "user", "content": context},
        ]
        # ProtoDocument with trees is large; 4096 still truncates mid-string often.
        max_tokens = max(int(self._settings.pm_ai_chat_max_tokens or 4096), 8192)
        last_error: Exception | None = None
        for attempt in range(3):
            try:
                reply = gateway.chat(messages, max_tokens=max_tokens)
                text = (
                    reply.get("choices", [{}])[0]
                    .get("message", {})
                    .get("content", "")
                ).strip()
                parsed = extract_json_object(text)
                # Service owns needId/version/status; coerce so minor model drift still validates.
                parsed["needId"] = need_id
                parsed["version"] = version
                parsed["status"] = "explore"
                parsed["layoutIntent"] = intent
                return validate_generated_document(
                    parsed, need_id=need_id, layout_intent=intent
                )
            except (json.JSONDecodeError, ValueError, KeyError, TypeError) as exc:
                last_error = exc
                if attempt < 2:
                    messages = messages + [
                        {
                            "role": "user",
                            "content": (
                                f"上一输出无效 ({exc!s})。请只输出一个完整、可 json.loads "
                                "的 ProtoDocument 对象：恰好 3 个 pages；每页 tree 浅层、"
                                "少量 elements；文案短；layout 仅在需要横排时写 direction/"
                                "gap/justify。禁止 markdown、注释、尾随文字。"
                            ),
                        }
                    ]
        assert last_error is not None
        raise last_error
