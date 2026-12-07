import json

import pytest

from app.agents.json_extract import extract_json_object, strip_markdown_fence


def test_strip_markdown_fence() -> None:
    raw = '```json\n{"a": 1}\n```'
    assert strip_markdown_fence(raw) == '{"a": 1}'


def test_extract_plain_object() -> None:
    assert extract_json_object('{"needId": "n1", "pages": []}')["needId"] == "n1"


def test_extract_fenced_object() -> None:
    raw = '```json\n{"needId": "n2", "version": 1}\n```'
    assert extract_json_object(raw)["needId"] == "n2"


def test_extract_object_with_prefix_noise() -> None:
    raw = '好的，这是结果：\n{"ok": true, "n": 2}\n谢谢'
    assert extract_json_object(raw) == {"ok": True, "n": 2}


def test_extract_unterminated_raises() -> None:
    with pytest.raises(json.JSONDecodeError):
        extract_json_object('{"pages": [{"id": "p1", "name": "截断')
