from __future__ import annotations

from app.services.proto_preflight import run_preflight


def _doc(
    *,
    pages: list[dict] | None = None,
    elements: list[dict] | None = None,
    layout_intent: str | None = "h5",
) -> dict:
    return {
        "layoutIntent": layout_intent,
        "pages": pages
        if pages is not None
        else [{"id": "p1", "name": "P1", "order": 0, "tree": {"id": "r", "type": "stack", "children": []}}],
        "elements": elements if elements is not None else [],
    }


def _el(eid: str, *, page: str = "p1", clause: str | None = "3.1", interactions=None) -> dict:
    row: dict = {"id": eid, "pageId": page, "docClauseId": clause, "props": {}}
    if interactions is not None:
        row["interactions"] = interactions
    return row


def _codes(issues: list) -> list[str]:
    return [i.code for i in issues]


def test_clean_document_ok() -> None:
    doc = _doc(elements=[_el("a"), _el("b")])
    result = run_preflight(doc)
    assert result.ok is True
    assert result.errors == []
    assert result.warnings == []


def test_bind_invalid_is_error() -> None:
    doc = _doc(
        pages=[
            {
                "id": "p1",
                "name": "P1",
                "order": 0,
                "tree": {
                    "id": "r",
                    "type": "stack",
                    "children": [{"id": "n1", "type": "button", "bindElementId": "missing"}],
                },
            }
        ],
        elements=[_el("a")],
    )
    result = run_preflight(doc)
    assert result.ok is False
    assert _codes(result.errors) == ["BIND_INVALID"]
    assert result.errors[0].ref == {"nodeId": "n1", "elementId": "missing"}


def test_bind_on_other_page_is_error() -> None:
    doc = _doc(
        pages=[
            {
                "id": "p1",
                "name": "P1",
                "order": 0,
                "tree": {
                    "id": "r",
                    "type": "stack",
                    "children": [{"id": "n1", "type": "button", "bindElementId": "b"}],
                },
            },
            {"id": "p2", "name": "P2", "order": 1, "tree": {"id": "r2", "type": "stack", "children": []}},
        ],
        elements=[_el("a", page="p1"), _el("b", page="p2")],
    )
    assert _codes(run_preflight(doc).errors) == ["BIND_INVALID"]


def test_navigate_target_missing_is_error() -> None:
    doc = _doc(
        elements=[
            _el(
                "a",
                interactions=[
                    {
                        "trigger": "click",
                        "actions": [{"kind": "navigate", "pageId": "nope"}],
                    }
                ],
            )
        ]
    )
    result = run_preflight(doc)
    assert _codes(result.errors) == ["NAV_TARGET_MISSING"]
    assert result.errors[0].ref == {"elementId": "a", "pageId": "nope"}


def test_orphan_many_is_warning_not_error() -> None:
    elements = [_el(f"e{i}", clause=None) for i in range(12)]
    result = run_preflight(_doc(elements=elements))
    assert result.ok is True
    assert result.errors == []
    assert _codes(result.warnings) == ["ORPHAN_LOW"]
    assert "12" in result.warnings[0].message


def test_orphan_low_warning_at_one() -> None:
    elements = [_el("e0", clause=None)]
    result = run_preflight(_doc(elements=elements))
    assert result.ok is True
    assert _codes(result.warnings) == ["ORPHAN_LOW"]


def test_tree_missing_warning_when_layout_intent_set() -> None:
    doc = _doc(
        pages=[{"id": "p1", "name": "P1", "order": 0}],
        elements=[_el("a")],
        layout_intent="h5",
    )
    result = run_preflight(doc)
    assert result.ok is True
    assert _codes(result.warnings) == ["TREE_MISSING"]
    assert result.warnings[0].ref == {"pageId": "p1"}


def test_no_tree_warning_without_layout_intent() -> None:
    doc = _doc(
        pages=[{"id": "p1", "name": "P1", "order": 0}],
        elements=[_el("a")],
        layout_intent=None,
    )
    assert run_preflight(doc).warnings == []