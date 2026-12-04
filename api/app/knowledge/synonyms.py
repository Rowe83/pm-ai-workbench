"""Static Chinese synonym expansion for library retrieval queries."""

from __future__ import annotations

from typing import Dict, Iterable, List, Set

# Bidirectional groups: any term expands to the whole group.
_SYNONYM_GROUPS: tuple[tuple[str, ...], ...] = (
    ("验证码", "短信码", "校验码", "动态码", "短信验证码"),
    ("登录", "登陆", "登入", "signin", "sign-in"),
    ("注册", "开户", "signup", "sign-up"),
    ("密码", "口令", "通行码"),
    ("风控", "风险控制", "反欺诈"),
    ("频控", "频率限制", "限流"),
    ("用户", "客户", "会员"),
)


def _build_lookup() -> Dict[str, Set[str]]:
    lookup: Dict[str, Set[str]] = {}
    for group in _SYNONYM_GROUPS:
        members = {term for term in group if term}
        for term in members:
            lookup.setdefault(term, set()).update(members)
    return lookup


_LOOKUP = _build_lookup()


def related_terms(token: str) -> Set[str]:
    key = (token or "").strip().lower()
    if not key:
        return set()
    # Prefer exact CJK match, then lowercased latin.
    if token in _LOOKUP:
        return set(_LOOKUP[token])
    return set(_LOOKUP.get(key, set()))


def expand_query(query: str) -> str:
    """Append synonym terms found in the query (stable order, no dupes)."""
    raw = (query or "").strip()
    if not raw:
        return ""

    extras: List[str] = []
    seen: Set[str] = {raw}
    # Longest-first so multi-char phrases win over shorter overlaps.
    terms = sorted(_LOOKUP.keys(), key=len, reverse=True)
    matched: Set[str] = set()
    for term in terms:
        if term in raw or term.lower() in raw.lower():
            matched.add(term)

    for term in matched:
        for related in sorted(_LOOKUP.get(term, ())):
            if related not in seen and related not in raw:
                extras.append(related)
                seen.add(related)

    if not extras:
        return raw
    return f"{raw} {' '.join(extras)}"


def expand_terms(terms: Iterable[str]) -> List[str]:
    out: List[str] = []
    seen: Set[str] = set()
    for term in terms:
        value = (term or "").strip()
        if not value or value in seen:
            continue
        seen.add(value)
        out.append(value)
        for related in sorted(related_terms(value)):
            if related not in seen:
                seen.add(related)
                out.append(related)
    return out
