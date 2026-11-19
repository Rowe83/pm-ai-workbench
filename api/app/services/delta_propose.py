from __future__ import annotations

import json
import re
from typing import Any

_PUNCT = re.compile(r"[，。！？、；,.!?;：:\s]+")


def heuristic_delta_payload(user_text: str) -> dict[str, Any]:
    core = _PUNCT.sub(" ", user_text).strip()[:24]
    text = core or "（按你刚才的说法）"
    return {
        "decided": [{"text": text, "basis": "对话 · 刚刚"}],
        "pending": [],
        "status": "proposed",
    }


def dumps_delta_content(payload: dict[str, Any]) -> str:
    return json.dumps(payload, ensure_ascii=False)
