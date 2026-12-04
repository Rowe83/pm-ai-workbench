from __future__ import annotations

from app.services.doc_structure import REQUIRED_CHAPTERS, validate_doc_structure


def _full_doc() -> str:
    return "\n\n".join(f"# {title}\n正文 {title}。" for title in REQUIRED_CHAPTERS)


def test_validate_doc_structure_complete() -> None:
    assert validate_doc_structure(_full_doc()) == []


def test_validate_doc_structure_missing_chapter() -> None:
    md = "# 背景\n\n# 目标\n\n# 范围\n"
    warnings = validate_doc_structure(md)
    assert any("页面与交互概览" in w for w in warnings)
    assert any("验收要点" in w for w in warnings)


def test_validate_doc_structure_wrong_order() -> None:
    parts = list(REQUIRED_CHAPTERS)
    parts[0], parts[1] = parts[1], parts[0]
    md = "\n\n".join(f"# {t}\n" for t in parts)
    warnings = validate_doc_structure(md)
    assert any("顺序" in w for w in warnings)


def test_validate_doc_structure_extra_h1() -> None:
    md = _full_doc() + "\n\n# 附录\n杂项"
    warnings = validate_doc_structure(md)
    assert any("非规范一级标题" in w for w in warnings)