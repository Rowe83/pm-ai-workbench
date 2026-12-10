from __future__ import annotations

from app.agents.proto_fixture import build_stub_document
from app.agents.proto_validate import UI_LEAF_TYPES, validate_generated_document


def _h5_doc(tree: dict) -> dict:
    return {
        "needId": "need-p3",
        "version": 1,
        "status": "explore",
        "fidelity": "L2",
        "layoutIntent": "h5",
        "viewport": {"w": 375, "h": 600},
        "pages": [{"id": "p0", "name": "测", "order": 0, "tree": tree}],
        "elements": [],
        "changes": [],
    }


def test_ui_leaf_types_include_phase3() -> None:
    assert "Skeleton" in UI_LEAF_TYPES
    assert "StateBanner" in UI_LEAF_TYPES


def test_sanitize_keeps_state_variants_and_skeleton() -> None:
    tree = {
        "id": "root",
        "type": "PageShell",
        "children": [
            {
                "id": "nav",
                "type": "NavBar",
                "layout": {"direction": "row", "justify": "between", "align": "center"},
                "children": [],
            },
            {
                "id": "box",
                "type": "Container",
                "stateVariants": {
                    "loading": {
                        "children": [
                            {
                                "id": "sk1",
                                "type": "Skeleton",
                                "props": {"height": "52px", "radius": "8px", "evil": 1},
                            }
                        ]
                    },
                    "bogus": {"children": []},
                },
                "children": [
                    {
                        "id": "sb",
                        "type": "StateBanner",
                        "props": {
                            "title": "空",
                            "description": "无数据",
                            "retryAction": "retry:load",
                        },
                    }
                ],
            },
        ],
    }
    out = validate_generated_document(
        _h5_doc(tree), need_id="need-p3", layout_intent="h5"
    )
    box = out["pages"][0]["tree"]["children"][1]
    assert "bogus" not in box.get("stateVariants", {})
    loading = box["stateVariants"]["loading"]["children"][0]
    assert loading["type"] == "Skeleton"
    assert loading["props"] == {"height": "52px", "radius": "8px"}
    sb = box["children"][0]
    assert sb["type"] == "StateBanner"
    assert sb["props"]["retryAction"] == "retry:load"


def test_sanitize_state_overrides_filters_unknown_prop_keys() -> None:
    tree = {
        "id": "root",
        "type": "PageShell",
        "children": [
            {
                "id": "nav",
                "type": "NavBar",
                "layout": {"direction": "row", "justify": "between", "align": "center"},
                "children": [],
            },
            {
                "id": "txt",
                "type": "Text",
                "props": {"text": "默认", "variant": "body"},
                "stateOverrides": {
                    "loading": {"text": "加载中", "evil": 1},
                    "bogus": {"text": "x"},
                },
            },
        ],
    }
    out = validate_generated_document(
        _h5_doc(tree), need_id="need-p3", layout_intent="h5"
    )
    txt = out["pages"][0]["tree"]["children"][1]
    assert "bogus" not in txt.get("stateOverrides", {})
    assert txt["stateOverrides"]["loading"] == {"text": "加载中"}


def test_stub_contains_phase3_variants_and_guide_modal() -> None:
    doc = build_stub_document(need_id="n", layout_intent="h5")
    found_variants = False
    found_guide_modal = False
    found_open_modal_action = False
    types: set[str] = set()

    def walk(n: dict) -> None:
        nonlocal found_variants, found_guide_modal, found_open_modal_action
        node_type = str(n.get("type"))
        types.add(node_type)
        props = n.get("props") or {}
        if isinstance(props, dict) and props.get("action") == "openModal:guide":
            found_open_modal_action = True
        if node_type == "Modal" and n.get("id") == "guide":
            found_guide_modal = True
        sv = n.get("stateVariants")
        if isinstance(sv, dict) and {"default", "empty", "error", "loading"} <= set(sv.keys()):
            found_variants = True
        for c in n.get("children") or []:
            if isinstance(c, dict):
                walk(c)
        if isinstance(sv, dict):
            for variant in sv.values():
                if isinstance(variant, dict):
                    for c in variant.get("children") or []:
                        if isinstance(c, dict):
                            walk(c)

    for page in doc["pages"]:
        walk(page["tree"])

    assert "Skeleton" in types
    assert "StateBanner" in types
    assert found_variants
    assert found_guide_modal
    assert found_open_modal_action
    assert "CheckboxRow" in types

    validate_generated_document(doc, need_id="n", layout_intent="h5")