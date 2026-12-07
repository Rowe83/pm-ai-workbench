from __future__ import annotations

from typing import Any

import pytest

from app.agents.proto_validate import validate_generated_document


def _h5_doc(
    *,
    need_id: str = "need-layout",
    tree_layout: dict[str, Any] | None = None,
) -> dict[str, Any]:
    section_a: dict[str, Any] = {
        "id": "sec-a",
        "type": "section",
        "children": [{"id": "t1", "type": "title", "bindElementId": "el-1"}],
    }
    if tree_layout is not None:
        section_a["layout"] = tree_layout
    return {
        "needId": need_id,
        "version": 1,
        "status": "explore",
        "fidelity": "L2",
        "layoutIntent": "h5",
        "viewport": {"w": 375, "h": 600},
        "pages": [
            {
                "id": "page-0",
                "name": "首页",
                "order": 0,
                "tree": {
                    "id": "root",
                    "type": "stack",
                    "children": [
                        section_a,
                        {
                            "id": "sec-b",
                            "type": "section",
                            "children": [{"id": "t2", "type": "text"}],
                        },
                    ],
                },
            }
        ],
        "elements": [
            {
                "id": "el-1",
                "pageId": "page-0",
                "name": "标题",
                "role": "title",
                "docClauseId": None,
                "props": {"text": "Hello"},
            }
        ],
        "changes": [],
    }


def _admin_doc(*, need_id: str = "need-admin") -> dict[str, Any]:
    return {
        "needId": need_id,
        "version": 1,
        "status": "explore",
        "fidelity": "L2",
        "layoutIntent": "admin",
        "viewport": {"w": 960, "h": 640},
        "pages": [
            {
                "id": "page-0",
                "name": "后台",
                "order": 0,
                "tree": {
                    "id": "root",
                    "type": "stack",
                    "layout": {"direction": "row", "gap": 8},
                    "children": [
                        {"id": "hdr", "type": "header"},
                        {"id": "side", "type": "sidebar"},
                        {"id": "main", "type": "main"},
                    ],
                },
            }
        ],
        "elements": [],
        "changes": [],
    }


def test_sanitize_keeps_row_gap_drops_evil() -> None:
    doc = _h5_doc(tree_layout={"direction": "row", "gap": 12, "evil": 1})
    out = validate_generated_document(doc, need_id="need-layout", layout_intent="h5")
    node = out["pages"][0]["tree"]["children"][0]
    assert node["layout"] == {"direction": "row", "gap": 12}


def test_sanitize_drops_invalid_direction() -> None:
    doc = _h5_doc(tree_layout={"direction": "diagonal", "gap": 8})
    out = validate_generated_document(doc, need_id="need-layout", layout_intent="h5")
    node = out["pages"][0]["tree"]["children"][0]
    assert node["layout"] == {"gap": 8}


def test_hierarchy_h5_and_admin_still_validate() -> None:
    h5 = validate_generated_document(
        _h5_doc(), need_id="need-layout", layout_intent="h5"
    )
    assert h5["pages"][0]["tree"]["type"] == "stack"
    assert "layout" not in h5["pages"][0]["tree"]["children"][0]

    admin = validate_generated_document(
        _admin_doc(), need_id="need-admin", layout_intent="admin"
    )
    assert admin["pages"][0]["tree"]["layout"] == {"direction": "row", "gap": 8}

    bad_h5 = _h5_doc()
    bad_h5["pages"][0]["tree"]["children"] = [{"id": "only", "type": "section"}]
    with pytest.raises(ValueError, match="h5 hierarchy"):
        validate_generated_document(bad_h5, need_id="need-layout", layout_intent="h5")

    bad_admin = _admin_doc()
    bad_admin["pages"][0]["tree"]["children"] = [
        {"id": "hdr", "type": "header"},
        {"id": "main", "type": "main"},
    ]
    with pytest.raises(ValueError, match="admin hierarchy"):
        validate_generated_document(
            bad_admin, need_id="need-admin", layout_intent="admin"
        )
