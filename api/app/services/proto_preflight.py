from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Dict, List, Mapping, Optional

from app.schemas.proto_preflight import PreflightIssue

ORPHAN_ERROR_MIN = 5


@dataclass
class PreflightResult:
    errors: List[PreflightIssue] = field(default_factory=list)
    warnings: List[PreflightIssue] = field(default_factory=list)

    @property
    def ok(self) -> bool:
        return len(self.errors) == 0


def _issue(
    severity: str, code: str, message: str, ref: Optional[Dict[str, Any]] = None
) -> PreflightIssue:
    return PreflightIssue(severity=severity, code=code, message=message, ref=ref)


def _walk_tree(node: Mapping[str, Any]) -> List[Mapping[str, Any]]:
    out: List[Mapping[str, Any]] = [node]
    for child in node.get("children") or []:
        out.extend(_walk_tree(child))
    return out


def run_preflight(document: Mapping[str, Any]) -> PreflightResult:
    result = PreflightResult()
    pages: List[Mapping[str, Any]] = list(document.get("pages") or [])
    elements: List[Mapping[str, Any]] = list(document.get("elements") or [])
    page_ids = {str(p.get("id")) for p in pages}
    element_page: Dict[str, str] = {
        str(e.get("id")): str(e.get("pageId")) for e in elements
    }
    layout_intent = document.get("layoutIntent")

    for page in pages:
        page_id = str(page.get("id"))
        tree = page.get("tree")
        if tree is None:
            if layout_intent:
                result.warnings.append(
                    _issue(
                        "warning",
                        "TREE_MISSING",
                        f"页面 {page.get('name', page_id)} 缺少结构树",
                        {"pageId": page_id},
                    )
                )
            continue
        for node in _walk_tree(tree):
            bind = node.get("bindElementId")
            if not bind:
                continue
            if element_page.get(str(bind)) != page_id:
                result.errors.append(
                    _issue(
                        "error",
                        "BIND_INVALID",
                        f"节点 {node.get('id')} 绑定的元素 {bind} 不存在或不在本页",
                        {"nodeId": str(node.get("id")), "elementId": str(bind)},
                    )
                )

    for element in elements:
        for interaction in element.get("interactions") or []:
            for action in interaction.get("actions") or []:
                if action.get("kind") != "navigate":
                    continue
                target = str(action.get("pageId"))
                if target not in page_ids:
                    result.errors.append(
                        _issue(
                            "error",
                            "NAV_TARGET_MISSING",
                            f"元素 {element.get('id')} 跳转目标页 {target} 不存在",
                            {"elementId": str(element.get("id")), "pageId": target},
                        )
                    )

    orphan_count = sum(1 for e in elements if not e.get("docClauseId"))
    if orphan_count >= ORPHAN_ERROR_MIN:
        result.errors.append(
            _issue(
                "error",
                "ORPHAN_THRESHOLD",
                f"{orphan_count} 个元素未关联条款（阈值 {ORPHAN_ERROR_MIN}）",
            )
        )
    elif orphan_count > 0:
        result.warnings.append(
            _issue(
                "warning",
                "ORPHAN_LOW",
                f"{orphan_count} 个元素未关联条款",
            )
        )
    return result