from __future__ import annotations

from typing import Any

from app.agents.proto_fixture import build_stub_document
from app.agents.proto_validate import validate_generated_document


def _minimal_doc(
    tree: dict[str, Any],
    *,
    need_id: str = "need-d2",
    layout_intent: str = "h5",
    elements: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    viewport = {"w": 375, "h": 812} if layout_intent == "h5" else {"w": 960, "h": 640}
    return {
        "needId": need_id,
        "version": 1,
        "status": "explore",
        "fidelity": "L2",
        "layoutIntent": layout_intent,
        "viewport": viewport,
        "pages": [
            {
                "id": "page-0",
                "name": "登录",
                "order": 0,
                "tree": tree,
            }
        ],
        "elements": elements if elements is not None else [],
        "changes": [],
    }


def test_sanitize_keeps_navbar_button_props_drops_evil_keys() -> None:
    tree = {
        "id": "root",
        "type": "PageShell",
        "layout": {"direction": "column"},
        "children": [
            {
                "id": "nav",
                "type": "NavBar",
                "layout": {"direction": "row", "justify": "between", "align": "center"},
                "style": {
                    "background": "#FFFFFF",
                    "borderBottom": "1px solid #EBEDF0",
                    "evilStyle": "hack",
                    "opacity": 0.9,
                },
                "props": {"title": "应丢弃的容器 props", "evil": True},
                "children": [
                    {
                        "id": "back",
                        "type": "IconButton",
                        "props": {
                            "icon": "chevron-left",
                            "ariaLabel": "返回",
                            "size": 20,
                            "onClick": "alert(1)",
                        },
                    },
                    {
                        "id": "title",
                        "type": "Text",
                        "props": {"text": "登录", "variant": "navTitle", "html": "<b>x</b>"},
                    },
                    {
                        "id": "help",
                        "type": "TextLink",
                        "props": {"text": "说明", "action": "openModal:guide"},
                    },
                ],
            },
            {
                "id": "btn",
                "type": "Button",
                "props": {
                    "text": "登录",
                    "variant": "primary",
                    "disabled": False,
                    "evilKey": "drop-me",
                },
            },
        ],
    }
    out = validate_generated_document(
        _minimal_doc(tree),
        need_id="need-d2",
        layout_intent="h5",
    )
    nav = out["pages"][0]["tree"]["children"][0]
    assert nav["type"] == "NavBar"
    assert nav["style"] == {
        "background": "#FFFFFF",
        "borderBottom": "1px solid #EBEDF0",
        "opacity": "0.9",
    }
    assert "props" not in nav or "evil" not in nav.get("props", {})

    back = nav["children"][0]
    assert back["props"] == {
        "icon": "chevron-left",
        "ariaLabel": "返回",
        "size": 20,
    }

    title = nav["children"][1]
    assert title["props"] == {"text": "登录", "variant": "navTitle"}

    btn = out["pages"][0]["tree"]["children"][1]
    assert btn["props"] == {
        "text": "登录",
        "variant": "primary",
        "disabled": False,
    }


def test_hierarchy_passes_with_navbar_without_two_sections() -> None:
    tree = {
        "id": "root",
        "type": "PageShell",
        "children": [
            {
                "id": "nav",
                "type": "NavBar",
                "children": [
                    {"id": "t", "type": "Text", "props": {"text": "首页"}},
                ],
            },
            {
                "id": "card",
                "type": "Card",
                "children": [
                    {"id": "btn", "type": "Button", "props": {"text": "下一步"}},
                ],
            },
        ],
    }
    out = validate_generated_document(
        _minimal_doc(tree),
        need_id="need-d2",
        layout_intent="h5",
    )
    types = {out["pages"][0]["tree"]["type"]}
    for child in out["pages"][0]["tree"]["children"]:
        types.add(child["type"])
    assert "NavBar" in types
    assert "section" not in types


def test_stub_document_validates() -> None:
    stub = build_stub_document("need-stub-d2", version=1, layout_intent="h5")
    out = validate_generated_document(
        stub,
        need_id="need-stub-d2",
        layout_intent="h5",
    )
    root = out["pages"][0]["tree"]
    assert root["type"] == "PageShell"

    def collect(node: dict[str, Any]) -> set[str]:
        found = {str(node.get("type") or "")}
        for child in node.get("children") or []:
            if isinstance(child, dict):
                found |= collect(child)
        return found

    types = set()
    for page in out["pages"]:
        types |= collect(page["tree"])
    assert "NavBar" in types
    assert "Button" in types
    assert "Card" in types
    assert "List" in types or "ListItem" in types
    assert "Modal" in types
