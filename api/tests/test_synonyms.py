from __future__ import annotations

from app.knowledge.synonyms import expand_query


def test_expand_query_adds_verification_synonyms() -> None:
    expanded = expand_query("短信码登录")
    assert "验证码" in expanded
    assert "短信码" in expanded


def test_expand_query_noop_when_unknown() -> None:
    assert expand_query("完全无关词xyz") == "完全无关词xyz"
