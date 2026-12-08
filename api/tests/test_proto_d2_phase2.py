from app.agents.proto_fixture import build_stub_document
from app.agents.proto_validate import _sanitize_layout, validate_generated_document
from app.agents.proto_bindings import materialize_selectable_bindings, sync_bound_tree_props
from app.services.proto_service import _filter_props


def test_sanitize_layout_align_space_between_alias() -> None:
    assert _sanitize_layout({"align": "space-between"}) == {"align": "between"}


def test_sanitize_phase2_types_and_layout_aliases() -> None:
    tree = {
        "id": "root",
        "type": "PageShell",
        "layout": {"direction": "column"},
        "children": [
            {
                "id": "nav",
                "type": "NavBar",
                "layout": {"direction": "row", "justify": "space-between", "align": "flex-start"},
                "children": [],
            },
            {
                "id": "grid",
                "type": "Grid",
                "layout": {"columns": 2, "gap": "8px", "marginTop": "2px", "padding": "10px"},
                "children": [
                    {
                        "id": "kv1",
                        "type": "KeyValueItem",
                        "props": {
                            "label": "投资者类型",
                            "value": "专业投资者",
                            "highlight": "success",
                            "evil": 1,
                        },
                    }
                ],
            },
            {
                "id": "agr",
                "type": "AgreementRow",
                "props": {
                    "title": "《风险揭示书》",
                    "tag": "必读",
                    "statusText": "已阅读",
                    "statusTone": "success",
                    "action": "openDoc:risk",
                },
            },
            {
                "id": "chk",
                "type": "CheckboxRow",
                "props": {"checked": False, "text": "我已阅读并同意"},
            },
        ],
    }
    doc = {
        "needId": "need-p2",
        "version": 1,
        "status": "explore",
        "fidelity": "L2",
        "layoutIntent": "h5",
        "viewport": {"w": 375, "h": 600},
        "pages": [{"id": "p0", "name": "签", "order": 0, "tree": tree}],
        "elements": [],
        "changes": [],
    }
    out = validate_generated_document(doc, need_id="need-p2", layout_intent="h5")
    nav = out["pages"][0]["tree"]["children"][0]
    assert nav["layout"]["justify"] == "between"
    assert nav["layout"]["align"] == "start"
    grid = out["pages"][0]["tree"]["children"][1]
    assert grid["layout"]["columns"] == 2
    assert grid["layout"]["marginTop"] == "2px"
    kv = grid["children"][0]
    assert kv["props"] == {
        "label": "投资者类型",
        "value": "专业投资者",
        "highlight": "success",
    }
    agr = out["pages"][0]["tree"]["children"][2]
    assert agr["props"]["statusText"] == "已阅读"
    assert agr["props"]["tag"] == "必读"


def test_filter_props_keeps_status_text_separate_from_tag() -> None:
    assert _filter_props({"statusText": "已阅读", "tag": "必读"}) == {
        "statusText": "已阅读",
        "tag": "必读",
    }
    assert _filter_props({"status": "未签署"}) == {"tag": "未签署"}


def test_stub_contains_phase2_nodes() -> None:
    doc = build_stub_document(need_id="n", layout_intent="h5")
    types: set[str] = set()

    def walk(n: dict) -> None:
        types.add(str(n.get("type")))
        for c in n.get("children") or []:
            if isinstance(c, dict):
                walk(c)

    for page in doc["pages"]:
        walk(page["tree"])
    assert "Grid" in types
    assert "KeyValueItem" in types
    assert "AgreementRow" in types or "CheckboxRow" in types


def test_materialize_and_sync_agreement_status() -> None:
    doc = {
        "needId": "need-p2",
        "version": 1,
        "status": "explore",
        "fidelity": "L2",
        "layoutIntent": "h5",
        "viewport": {"w": 375, "h": 600},
        "pages": [
            {
                "id": "p0",
                "name": "签",
                "order": 0,
                "tree": {
                    "id": "root",
                    "type": "PageShell",
                    "children": [
                        {
                            "id": "agr",
                            "type": "AgreementRow",
                            "props": {
                                "title": "合同",
                                "tag": "核心",
                                "statusText": "待阅读",
                                "statusTone": "primary",
                            },
                        }
                    ],
                },
            }
        ],
        "elements": [],
        "changes": [],
    }
    out = materialize_selectable_bindings(doc)
    el = next(e for e in out["elements"] if e["id"].endswith("agr") or "agr" in e["id"])
    sync_bound_tree_props(out, el["id"], {"statusText": "已阅读", "statusTone": "success"})
    node = out["pages"][0]["tree"]["children"][0]
    assert node["props"]["statusText"] == "已阅读"
    assert node["props"]["statusTone"] == "success"
    assert node["props"]["tag"] == "核心"