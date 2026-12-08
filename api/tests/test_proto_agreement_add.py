from __future__ import annotations

from app.agents.proto_tree_ops import find_agreement_parent_near_focus
from app.agents.proto_tree_patch_agent import (
    _extract_list_item_label,
    _stub_add_agreement_row,
    repair_add_list_item_if_needed,
    wants_add_agreement_row,
)


def test_extract_label_strips_tiao_prefix_and_book_title() -> None:
    assert _extract_list_item_label("加一条补充协议") == "补充协议"
    assert _extract_list_item_label("加一条《补充协议》") == "《补充协议》"
    assert (
        _extract_list_item_label("在协议清单加一条《补充协议》") == "《补充协议》"
    )
    assert _extract_list_item_label("新增列表项「希瓦小牛」") == "希瓦小牛"
    assert _extract_list_item_label("加一条希瓦小牛") == "希瓦小牛"
    assert _extract_list_item_label("加一条协议") == "新列表项"
    assert _extract_list_item_label("新增协议行", default="新协议") == "新协议"


def test_wants_add_agreement_row() -> None:
    assert wants_add_agreement_row("加一条协议") is True
    assert wants_add_agreement_row("在协议清单加一条《补充协议》") is True
    assert wants_add_agreement_row("新增列表项「希瓦小牛」") is False
    assert wants_add_agreement_row("把协议改成已阅读") is False


def _agreement_tree() -> dict:
    return {
        "id": "root",
        "type": "PageShell",
        "children": [
            {
                "id": "card",
                "type": "Card",
                "children": [
                    {
                        "id": "agr-1",
                        "type": "AgreementRow",
                        "bindElementId": "el-agr-1",
                        "layout": {
                            "direction": "row",
                            "align": "center",
                            "justify": "between",
                            "padding": "10px 12px",
                        },
                        "style": {"background": "#F7F8FA", "borderRadius": "8px"},
                        "props": {
                            "title": "产品说明书",
                            "tag": "必读",
                            "statusText": "已阅读",
                            "statusTone": "success",
                        },
                    },
                    {
                        "id": "agr-2",
                        "type": "AgreementRow",
                        "bindElementId": "el-agr-2",
                        "props": {
                            "title": "风险揭示书",
                            "tag": "必读",
                            "statusText": "已阅读",
                            "statusTone": "success",
                        },
                    },
                ],
            }
        ],
    }


def test_find_agreement_parent_near_focus() -> None:
    tree = _agreement_tree()
    parent = find_agreement_parent_near_focus(
        tree, focus_node_id="agr-2", focus_element_id="el-agr-2"
    )
    assert parent is not None
    assert parent["id"] == "card"


def test_stub_add_agreement_row_new_row_phrase_uses_default_title() -> None:
    tree = _agreement_tree()
    page = {"id": "p0", "tree": tree}
    document = {"pages": [page], "elements": []}
    out = _stub_add_agreement_row(
        document,
        tree,
        page,
        message="新增协议行",
        focus_node_id="agr-2",
        focus_element_id="el-agr-2",
    )
    children = out["newSubtree"]["children"]
    new = children[-1]
    assert new["props"]["title"] == "新协议"


def test_stub_add_agreement_row_matches_sibling_shape() -> None:
    tree = _agreement_tree()
    page = {"id": "p0", "tree": tree}
    document = {"pages": [page], "elements": []}
    out = _stub_add_agreement_row(
        document,
        tree,
        page,
        message="在协议清单加一条《补充协议》",
        focus_node_id="agr-2",
        focus_element_id="el-agr-2",
    )
    assert out["targetNodeId"] == "card"
    children = out["newSubtree"]["children"]
    assert len(children) == 3
    assert all(c["type"] == "AgreementRow" for c in children)
    new = children[2]
    assert new["props"]["title"] == "《补充协议》"
    assert new["props"]["tag"] == "必读"
    assert new["props"]["statusText"] == "待阅读"
    assert new["props"].get("statusTone")
    assert new.get("style") == {
        "background": "#F7F8FA",
        "borderRadius": "8px",
    }


def test_repair_agreement_add_when_model_emits_list_item() -> None:
    tree = _agreement_tree()
    page = {"id": "p0", "tree": tree}
    document = {"pages": [page], "elements": []}
    fake_out = {
        "targetNodeId": "card",
        "newSubtree": {
            "id": "card",
            "type": "Card",
            "children": [
                tree["children"][0]["children"][0],
                tree["children"][0]["children"][1],
                {
                    "id": "bad",
                    "type": "ListItem",
                    "props": {"text": "条补充协议", "title": "条补充协议"},
                },
            ],
        },
        "elementsDelta": {"upsert": [], "removeIds": []},
        "change_text": "新增",
        "assistant_text": "ok",
    }
    repaired = repair_add_list_item_if_needed(
        document,
        tree,
        page,
        fake_out,
        message="加一条补充协议",
        focus_node_id="agr-1",
        focus_element_id="el-agr-1",
    )
    children = repaired["newSubtree"]["children"]
    assert not any(c.get("type") == "ListItem" for c in children)
    agreement_rows = [c for c in children if c.get("type") == "AgreementRow"]
    assert len(agreement_rows) == 3
    titles = [(c.get("props") or {}).get("title") for c in agreement_rows]
    assert "补充协议" in titles
    assert "产品说明书" in titles
