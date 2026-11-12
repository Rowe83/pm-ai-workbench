"""Lexical helpers for keyword match and hybrid relevance gates."""

from __future__ import annotations

import re
from typing import Set

_TOKEN_RE = re.compile(r"[\u4e00-\u9fff]+|[A-Za-z0-9_]+")


def lexical_tokens(text: str) -> Set[str]:
    tokens: Set[str] = set()
    for part in _TOKEN_RE.findall(text or ""):
        if re.fullmatch(r"[\u4e00-\u9fff]+", part):
            if len(part) == 1:
                tokens.add(part)
            else:
                for index in range(len(part) - 1):
                    tokens.add(part[index : index + 2])
        else:
            tokens.add(part.lower())
    return tokens


def lexical_overlap_ratio(query: str, text: str) -> float:
    query_tokens = lexical_tokens(query)
    if not query_tokens:
        return 0.0
    return len(query_tokens & lexical_tokens(text)) / len(query_tokens)


def has_lexical_overlap(query: str, text: str) -> bool:
    return lexical_overlap_ratio(query, text) > 0.0
