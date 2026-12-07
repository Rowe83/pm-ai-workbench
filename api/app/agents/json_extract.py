"""Best-effort extraction of a JSON object from model text."""

from __future__ import annotations

import json
import re
from typing import Any


def strip_markdown_fence(text: str) -> str:
    raw = (text or "").strip()
    if not raw.startswith("```"):
        return raw
    body = raw.split("\n", 1)[-1]
    return body.rsplit("```", 1)[0].strip()


def extract_json_object(text: str) -> dict[str, Any]:
    """Parse the first top-level JSON object from model output.

    Raises json.JSONDecodeError when no complete object can be parsed.
    """
    cleaned = strip_markdown_fence(text)
    if not cleaned:
        raise json.JSONDecodeError("Expecting value", cleaned, 0)

    try:
        parsed = json.loads(cleaned)
        if isinstance(parsed, dict):
            return parsed
        raise json.JSONDecodeError("expected JSON object", cleaned, 0)
    except json.JSONDecodeError:
        pass

    start = cleaned.find("{")
    if start < 0:
        raise json.JSONDecodeError("Expecting object", cleaned, 0)

    depth = 0
    in_string = False
    escape = False
    for index in range(start, len(cleaned)):
        ch = cleaned[index]
        if in_string:
            if escape:
                escape = False
            elif ch == "\\":
                escape = True
            elif ch == '"':
                in_string = False
            continue
        if ch == '"':
            in_string = True
            continue
        if ch == "{":
            depth += 1
        elif ch == "}":
            depth -= 1
            if depth == 0:
                chunk = cleaned[start : index + 1]
                parsed = json.loads(chunk)
                if not isinstance(parsed, dict):
                    raise json.JSONDecodeError("expected JSON object", chunk, 0)
                return parsed

    # Truncated JSON often leaves depth > 0 or an open string.
    match = re.search(r"\{[\s\S]*", cleaned[start:])
    snippet = match.group(0) if match else cleaned[start : start + 80]
    raise json.JSONDecodeError(
        "Unterminated JSON object",
        snippet,
        max(len(snippet) - 1, 0),
    )
