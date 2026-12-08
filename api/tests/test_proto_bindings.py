from __future__ import annotations

from app.agents.proto_bindings import (
    ensure_selectable_bindings,
    resolve_focus_element_id,
    sync_bound_tree_props,
)


def _d2_doc_empty_elements() -> dict:
    return {
        "needId": "n1",
        "version": 1,
        "status": "explore",
        "layoutIntent": "h5",
        "viewport": {"w": 375, "h": 600},
        "pages": [
            {
                "id": "p_sign_entry",
                "name": "签署入口",
                "order": 0,
                "tree": {
                    "id": "root",
                    "type": "PageShell",
                    "children": [
                        {
                            "id": "refresh_entry",
                            "type": "Button",
                            "props": {"text": "刷新状态", "variant": "primary"},
                        },
                        {
                            "id": "title_entry",
                            "type": "Text",
                            "props": {"text": "私募协议签署", "variant": "navTitle"},
                        },
                    ],
                },
            }
        ],
        "elements": [],
        "changes": [],
    }


def test_ensure_selectable_bindings_materializes_elements() -> None:
    doc = ensure_selectable_bindings(_d2_doc_empty_elements())
    ids = {el["id"] for el in doc["elements"]}
    assert "el-refresh_entry" in ids
    assert "el-title_entry" in ids
    btn = doc["pages"][0]["tree"]["children"][0]
    assert btn["bindElementId"] == "el-refresh_entry"
    assert next(el for el in doc["elements"] if el["id"] == "el-refresh_entry")[
        "props"
    ]["text"] == "刷新状态"


def test_resolve_focus_accepts_node_id_alias() -> None:
    doc = ensure_selectable_bindings(_d2_doc_empty_elements())
    assert (
        resolve_focus_element_id(
            doc, focus_element_id="refresh_entry", page_id="p_sign_entry"
        )
        == "el-refresh_entry"
    )
    assert (
        resolve_focus_element_id(
            doc, focus_element_id="el-refresh_entry", page_id=None
        )
        == "el-refresh_entry"
    )


def test_sync_bound_tree_props_updates_button() -> None:
    doc = ensure_selectable_bindings(_d2_doc_empty_elements())
    sync_bound_tree_props(
        doc, "el-refresh_entry", {"text": "立即刷新", "background": "#25a97a"}
    )
    btn = doc["pages"][0]["tree"]["children"][0]
    assert btn["props"]["text"] == "立即刷新"
    assert btn["style"]["background"] == "#25a97a"


def test_sync_bound_tree_props_updates_list_item_tag_only() -> None:
    doc = {
        "pages": [
            {
                "id": "p1",
                "tree": {
                    "id": "list",
                    "type": "List",
                    "children": [
                        {
                            "id": "item",
                            "type": "ListItem",
                            "bindElementId": "el-item",
                            "props": {
                                "text": "稳健增长2号",
                                "title": "稳健增长2号",
                                "tag": "未签署",
                            },
                        }
                    ],
                },
            }
        ],
        "elements": [
            {
                "id": "el-item",
                "pageId": "p1",
                "name": "稳健增长2号",
                "role": "other",
                "props": {"text": "稳健增长2号", "tag": "未签署"},
            }
        ],
    }
    sync_bound_tree_props(doc, "el-item", {"tag": "已签署"})
    item = doc["pages"][0]["tree"]["children"][0]
    assert item["props"]["tag"] == "已签署"
    assert item["props"]["title"] == "稳健增长2号"
    assert item["props"]["text"] == "稳健增长2号"
