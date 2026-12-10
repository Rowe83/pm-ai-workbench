"""Materialize selectable element bindings for D2 tree leaves.

Mirrors web `ensureSelectableBindings`: LLM often emits PageShell trees with
props on leaves but `elements: []`. Canvas / NL patch need element ids.
"""

from __future__ import annotations

from typing import Any, Dict, List, Mapping, MutableMapping, Optional, Set

SELECTABLE_D2_TYPES: Set[str] = {
    "Button",
    "Text",
    "TextLink",
    "IconButton",
    "ListItem",
    "Badge",
    "AlertBox",
    "TabItem",
    "Modal",
    "KeyValueItem",
    "AgreementRow",
    "CheckboxRow",
    "StateBanner",
}


def _as_props(node: Mapping[str, Any]) -> Dict[str, Any]:
    raw = node.get("props")
    return dict(raw) if isinstance(raw, dict) else {}


def _as_style(node: Mapping[str, Any]) -> Dict[str, Any]:
    raw = node.get("style")
    return dict(raw) if isinstance(raw, dict) else {}


def _label_from_node(node: Mapping[str, Any]) -> str:
    props = _as_props(node)
    for key in ("text", "title", "label", "ariaLabel", "description", "body"):
        value = props.get(key)
        if isinstance(value, str) and value.strip():
            return value.strip()
    return str(node.get("type") or "元素")


def _role_from_node(node: Mapping[str, Any]) -> str:
    node_type = str(node.get("type") or "")
    if node_type in {"Button", "IconButton"}:
        return "button"
    if node_type == "TextLink":
        return "link"
    if node_type == "Text":
        variant = _as_props(node).get("variant")
        if variant in {"navTitle", "titleMd"}:
            return "title"
        return "text"
    if node_type == "AlertBox":
        return "tip"
    return "other"


def _element_props_from_node(node: Mapping[str, Any]) -> Dict[str, Any]:
    props = _as_props(node)
    style = _as_style(node)
    out: Dict[str, Any] = {}
    label = _label_from_node(node)
    if label:
        out["text"] = label
    node_type = str(node.get("type") or "")
    for key in (
        "title",
        "description",
        "tag",
        "statusText",
        "statusTone",
        "highlight",
        "value",
        "label",
    ):
        value = props.get(key)
        if isinstance(value, str) and value.strip():
            out[key] = value.strip()
    if node_type == "CheckboxRow" and isinstance(props.get("checked"), bool):
        out["checked"] = props["checked"]
    if isinstance(props.get("disabled"), bool):
        out["disabled"] = props["disabled"]
    if isinstance(style.get("background"), str):
        out["background"] = style["background"]
    if isinstance(style.get("color"), str):
        out["color"] = style["color"]
    radius = style.get("borderRadius")
    if isinstance(radius, (int, float)):
        out["radius"] = int(radius)
    elif isinstance(radius, str) and radius.endswith("px"):
        try:
            out["radius"] = int(float(radius[:-2]))
        except ValueError:
            pass
    return out


def _bind_node(
    node: MutableMapping[str, Any],
    page_id: str,
    elements_by_id: Dict[str, dict[str, Any]],
) -> None:
    children = node.get("children")
    if isinstance(children, list):
        for child in children:
            if isinstance(child, dict):
                _bind_node(child, page_id, elements_by_id)

    node_type = str(node.get("type") or "")
    if node_type not in SELECTABLE_D2_TYPES:
        return

    existing_bind = node.get("bindElementId")
    bind = existing_bind.strip() if isinstance(existing_bind, str) else ""
    if bind and bind in elements_by_id:
        node["bindElementId"] = bind
        return

    node_id = str(node.get("id") or "").strip() or "node"
    element_id = bind or f"el-{node_id}"
    if element_id not in elements_by_id:
        elements_by_id[element_id] = {
            "id": element_id,
            "pageId": page_id,
            "name": _label_from_node(node)[:24],
            "role": _role_from_node(node),
            "docClauseId": None,
            "props": _element_props_from_node(node),
        }
    node["bindElementId"] = element_id


def ensure_selectable_bindings(document: Mapping[str, Any]) -> dict[str, Any]:
    """Return a copy of document with D2 leaves bound to elements[]."""
    out = dict(document)
    elements_raw = out.get("elements")
    elements_list: List[dict[str, Any]] = [
        dict(item)
        for item in (elements_raw if isinstance(elements_raw, list) else [])
        if isinstance(item, dict) and item.get("id")
    ]
    elements_by_id = {str(item["id"]): item for item in elements_list}

    pages_out: List[dict[str, Any]] = []
    for page in out.get("pages") or []:
        if not isinstance(page, dict):
            continue
        page_copy = dict(page)
        page_id = str(page_copy.get("id") or "")
        tree = page_copy.get("tree")
        if isinstance(tree, dict) and page_id:
            tree_copy = dict(tree)
            _bind_node(tree_copy, page_id, elements_by_id)
            page_copy["tree"] = tree_copy
        pages_out.append(page_copy)

    out["pages"] = pages_out
    out["elements"] = list(elements_by_id.values())
    return out


def sync_bound_tree_props(
    document: MutableMapping[str, Any],
    element_id: str,
    props_patch: Mapping[str, Any],
) -> None:
    """Mutate tree nodes bound to element_id so canvas D2 props/style stay in sync."""

    def walk(node: Any) -> None:
        if not isinstance(node, dict):
            return
        children = node.get("children")
        if isinstance(children, list):
            for child in children:
                walk(child)
        if node.get("bindElementId") != element_id:
            return
        props = _as_props(node)
        style = _as_style(node)
        if "text" in props_patch:
            text = props_patch["text"]
            props["text"] = text
            # ListItem left label often lives in title; keep in sync unless title
            # is patched explicitly in the same request.
            if "title" not in props_patch:
                props["title"] = text
            if "label" in props:
                props["label"] = text
        if "title" in props_patch:
            props["title"] = props_patch["title"]
            if "text" not in props_patch:
                props["text"] = props_patch["title"]
        if "description" in props_patch:
            props["description"] = props_patch["description"]
        if "tag" in props_patch:
            # ListItem right-side status chip (e.g. 未签署 / 已签署).
            props["tag"] = props_patch["tag"]
        if "disabled" in props_patch:
            props["disabled"] = props_patch["disabled"]
        if "background" in props_patch:
            style["background"] = props_patch["background"]
        if "color" in props_patch:
            style["color"] = props_patch["color"]
        if "radius" in props_patch:
            style["borderRadius"] = f"{props_patch['radius']}px"
        if "fontsize" in props_patch:
            style["fontSize"] = props_patch["fontsize"]
        if "fontWeight" in props_patch:
            style["fontWeight"] = props_patch["fontWeight"]
        for key in ("statusText", "statusTone", "highlight", "label", "value"):
            if key in props_patch:
                props[key] = props_patch[key]
        if "checked" in props_patch:
            props["checked"] = bool(props_patch["checked"])
        node["props"] = props
        node["style"] = style

    for page in document.get("pages") or []:
        if isinstance(page, dict):
            walk(page.get("tree"))


def resolve_focus_element_id(
    document: Mapping[str, Any],
    *,
    focus_element_id: Optional[str],
    page_id: Optional[str],
) -> Optional[str]:
    """Resolve focus to an element id, accepting node ids / el-<nodeId> aliases."""
    elements = [
        item
        for item in (document.get("elements") or [])
        if isinstance(item, dict) and item.get("id")
    ]
    if not elements:
        return None

    by_id = {str(item["id"]): item for item in elements}
    focus = (focus_element_id or "").strip()
    if focus:
        if focus in by_id:
            return focus
        alias = f"el-{focus}"
        if alias in by_id:
            return alias
        # Focus may be a tree node id already bound.
        for page in document.get("pages") or []:
            if not isinstance(page, dict):
                continue
            from app.agents.proto_tree_ops import find_node

            tree = page.get("tree")
            if not isinstance(tree, Mapping):
                continue
            node = find_node(tree, focus)
            if node and isinstance(node.get("bindElementId"), str):
                bind = node["bindElementId"]
                if bind in by_id:
                    return bind

    if page_id:
        for item in elements:
            if item.get("pageId") == page_id:
                return str(item["id"])
    return str(elements[0]["id"])


materialize_selectable_bindings = ensure_selectable_bindings
