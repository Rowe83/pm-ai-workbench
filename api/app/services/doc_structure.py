from __future__ import annotations

import re

REQUIRED_CHAPTERS: tuple[str, ...] = (
    "背景",
    "目标",
    "范围",
    "页面与交互概览",
    "验收要点",
)

_H1_RE = re.compile(r"^#\s+(.+?)\s*$")


def _h1_titles(md: str) -> list[str]:
    titles: list[str] = []
    for line in md.splitlines():
        match = _H1_RE.match(line.strip())
        if match:
            titles.append(match.group(1).strip())
    return titles


def validate_doc_structure(md: str) -> list[str]:
    """Return human-readable warnings for missing or mis-ordered required chapters."""
    warnings: list[str] = []
    found = _h1_titles(md)

    for chapter in REQUIRED_CHAPTERS:
        if chapter not in found:
            warnings.append(f"缺少章节：# {chapter}")

    positions: list[int] = []
    for chapter in REQUIRED_CHAPTERS:
        if chapter in found:
            positions.append(found.index(chapter))
    if len(positions) > 1 and positions != sorted(positions):
        warnings.append("章节顺序与规范不一致（应按：背景 → 目标 → 范围 → 页面与交互概览 → 验收要点）")

    extra = [t for t in found if t not in REQUIRED_CHAPTERS]
    if extra:
        warnings.append(f"存在非规范一级标题：{', '.join(extra[:5])}")

    return warnings