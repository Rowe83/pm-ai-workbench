from __future__ import annotations

import pytest

from app.knowledge.parsers import ParseError, extract_text


def test_extract_txt_and_md() -> None:
    assert extract_text("a.txt", "hello 验证码".encode("utf-8")) == "hello 验证码"
    assert "标题" in extract_text("note.md", "# 标题\n\n正文".encode("utf-8"))


def test_extract_rejects_unsupported() -> None:
    with pytest.raises(ParseError) as exc:
        extract_text("photo.png", b"\x89PNG")
    assert exc.value.code == "UNSUPPORTED_FILE_TYPE"


def test_extract_empty_txt() -> None:
    with pytest.raises(ParseError) as exc:
        extract_text("empty.txt", b"   ")
    assert exc.value.code == "EMPTY_FILE"
