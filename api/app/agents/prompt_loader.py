"""Shared loader for `system: |` block scalars in services/ai_engine/prompts/*.yaml.

Only the `system` block scalar is needed, so a tiny stdlib parser is used
instead of adding a YAML dependency. Callers own caching (`lru_cache`).
"""

from __future__ import annotations

import textwrap
from pathlib import Path
from typing import List


def parse_system_block(text: str) -> str:
    lines = text.splitlines()
    for index, line in enumerate(lines):
        if not line.startswith("system:"):
            continue
        header = line[len("system:") :].strip()
        if header not in ("|", "|-", "|+", ">", ">-", ">+"):
            inline = header.strip("\"'")
            if inline:
                return inline
            raise ValueError("prompt: `system` must be a block scalar")
        block: List[str] = []
        for body in lines[index + 1 :]:
            if body.strip() and not body[0].isspace():
                break
            block.append(body)
        system = textwrap.dedent("\n".join(block)).strip()
        if system:
            return system
        break
    raise ValueError("prompt: missing non-empty `system` field")


def load_system_prompt(path: Path) -> str:
    return parse_system_block(path.read_text(encoding="utf-8"))
