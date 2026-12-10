from __future__ import annotations

from typing import Any, Mapping

from app.agents.proto_fixture import VIEWPORTS

CONTAINER_TYPES = frozenset(
    {"stack", "header", "sidebar", "main", "section", "footer"}
)
LEAF_TYPES = frozenset(
    {"title", "subtitle", "field", "input", "button", "tip", "text", "spacer"}
)
UI_CONTAINER_TYPES = frozenset(
    {
        "PageShell",
        "Container",
        "NavBar",
        "Card",
        "List",
        "Modal",
        "StickyFooter",
        "AlertBox",
        "TabBar",
        "Grid",
    }
)
UI_LEAF_TYPES = frozenset(
    {
        "IconButton",
        "Text",
        "TextLink",
        "Button",
        "ListItem",
        "Badge",
        "TabItem",
        "KeyValueItem",
        "AgreementRow",
        "CheckboxRow",
        "Skeleton",
        "StateBanner",
    }
)
_ALLOWED_UI_STATE_KEYS = frozenset({"default", "empty", "error", "loading"})
ALL_TYPES = CONTAINER_TYPES | LEAF_TYPES | UI_CONTAINER_TYPES | UI_LEAF_TYPES

_REQUIRED_DOC_KEYS = frozenset(
    {"needId", "version", "status", "pages", "elements", "layoutIntent", "viewport"}
)

_ALLOWED_LAYOUT_KEYS = frozenset(
    {
        "direction",
        "gap",
        "padding",
        "margin",
        "flex",
        "justify",
        "align",
        "columns",
        "marginTop",
    }
)
_JUSTIFY_ALIASES = {
    "space-between": "between",
    "flex-start": "start",
    "flex-end": "end",
}
_ALIGN_ALIASES = {
    "flex-start": "start",
    "flex-end": "end",
    "space-between": "between",
}
_ALLOWED_GRID_COLUMNS = frozenset({2, 3, 4})
_ALLOWED_DIRECTION = frozenset({"row", "column"})
_ALLOWED_JUSTIFY = frozenset({"start", "center", "end", "between", "around"})
_ALLOWED_ALIGN = frozenset({"start", "center", "end", "stretch", "between"})

_ALLOWED_STYLE_KEYS = frozenset(
    {
        "background",
        "borderRadius",
        "borderBottom",
        "borderTop",
        "borderColor",
        "color",
        "opacity",
        "fontSize",
        "fontWeight",
        "height",
        "width",
    }
)
_ALLOWED_PROP_KEYS = frozenset(
    {
        "text",
        "title",
        "body",
        "description",
        "tag",
        "icon",
        "ariaLabel",
        "variant",
        "tone",
        "action",
        "disabled",
        "checked",
        "size",
        "open",
        "active",
        "label",
        "value",
        "highlight",
        "statusText",
        "statusTone",
        "retryAction",
        "height",
        "width",
        "radius",
    }
)

_PROPS_BY_TYPE: dict[str, frozenset[str]] = {
    "Grid": frozenset(),
    "KeyValueItem": frozenset({"label", "value", "highlight"}),
    "AgreementRow": frozenset(
        {"title", "tag", "statusText", "statusTone", "action"}
    ),
    "CheckboxRow": frozenset({"checked", "text"}),
    "Badge": frozenset({"text", "tone"}),
    "AlertBox": frozenset({"title", "text", "icon", "tone"}),
    "Skeleton": frozenset({"height", "width", "radius"}),
    "StateBanner": frozenset(
        {"icon", "title", "description", "retryAction"}
    ),
}


def _sanitize_layout(raw: Any) -> dict[str, Any] | None:
    if not isinstance(raw, Mapping):
        return None

    out: dict[str, Any] = {}
    for key, value in raw.items():
        if key not in _ALLOWED_LAYOUT_KEYS:
            continue
        if key == "direction":
            if isinstance(value, str) and value in _ALLOWED_DIRECTION:
                out[key] = value
            continue
        if key == "justify":
            if isinstance(value, str):
                normalized = _JUSTIFY_ALIASES.get(value, value)
                if normalized in _ALLOWED_JUSTIFY:
                    out[key] = normalized
            continue
        if key == "align":
            if isinstance(value, str):
                normalized = _ALIGN_ALIASES.get(value, value)
                if normalized in _ALLOWED_ALIGN:
                    out[key] = normalized
            continue
        if key == "columns":
            col: int | float | None = None
            if isinstance(value, bool):
                continue
            if isinstance(value, (int, float)):
                col = value
            elif isinstance(value, str) and value.strip().isdigit():
                col = int(value.strip())
            if col is not None:
                out[key] = int(col) if int(col) in _ALLOWED_GRID_COLUMNS else 2
            else:
                out[key] = 2
            continue
        if key == "marginTop":
            if isinstance(value, bool):
                continue
            if isinstance(value, (int, float)):
                out[key] = str(value)
            elif isinstance(value, str) and value.strip():
                out[key] = value
            continue
        if key in {"gap", "flex"}:
            if isinstance(value, bool):
                continue
            if isinstance(value, (int, float)):
                out[key] = value
            elif isinstance(value, str) and value.strip():
                out[key] = value
            continue
        if key in {"padding", "margin"}:
            if isinstance(value, bool):
                continue
            if isinstance(value, (int, float)):
                out[key] = str(value)
            elif isinstance(value, str) and value.strip():
                out[key] = value
            continue

    return out or None


def _sanitize_style(raw: Any) -> dict[str, str] | None:
    if not isinstance(raw, Mapping):
        return None

    out: dict[str, str] = {}
    for key, value in raw.items():
        if key not in _ALLOWED_STYLE_KEYS:
            continue
        if isinstance(value, bool):
            continue
        if isinstance(value, (int, float)):
            out[key] = str(value)
            continue
        if isinstance(value, str) and value.strip():
            out[key] = value
    return out or None


def _sanitize_props(node_type: str, raw: Any) -> dict[str, Any] | None:
    if not isinstance(raw, Mapping):
        return None

    allowed_keys = _PROPS_BY_TYPE.get(node_type, _ALLOWED_PROP_KEYS)

    out: dict[str, Any] = {}
    for key, value in raw.items():
        if key not in allowed_keys:
            continue
        if key == "open":
            if isinstance(value, bool):
                out[key] = value
            continue
        if isinstance(value, bool):
            out[key] = value
            continue
        if isinstance(value, (int, float)) and not isinstance(value, bool):
            out[key] = value
            continue
        if isinstance(value, str):
            out[key] = value
            continue
    return out or None


def _iter_variant_children(node: Mapping[str, Any]) -> list[Mapping[str, Any]]:
    raw = node.get("stateVariants")
    if not isinstance(raw, Mapping):
        return []
    out: list[Mapping[str, Any]] = []
    for key in _ALLOWED_UI_STATE_KEYS:
        entry = raw.get(key)
        if not isinstance(entry, Mapping):
            continue
        children = entry.get("children")
        if not isinstance(children, list):
            continue
        for child in children:
            if isinstance(child, Mapping):
                out.append(child)
    return out


def _collect_types(node: Mapping[str, Any]) -> set[str]:
    found = {str(node.get("type") or "")}
    for child in node.get("children") or []:
        if isinstance(child, Mapping):
            found |= _collect_types(child)
    for child in _iter_variant_children(node):
        found |= _collect_types(child)
    return found


def _count_type(node: Mapping[str, Any], type_name: str) -> int:
    n = 1 if node.get("type") == type_name else 0
    for child in node.get("children") or []:
        if isinstance(child, Mapping):
            n += _count_type(child, type_name)
    for child in _iter_variant_children(node):
        n += _count_type(child, type_name)
    return n


def _sanitize_state_variants(
    raw: Any,
    *,
    page_id: str,
    element_ids: set[str],
) -> dict[str, dict[str, Any]] | None:
    if not isinstance(raw, Mapping):
        return None

    out: dict[str, dict[str, Any]] = {}
    for key in _ALLOWED_UI_STATE_KEYS:
        entry = raw.get(key)
        if not isinstance(entry, Mapping):
            continue
        children_raw = entry.get("children")
        if not isinstance(children_raw, list):
            continue
        children: list[dict[str, Any]] = []
        for child in children_raw:
            if not isinstance(child, Mapping):
                raise ValueError("stateVariants children must contain objects")
            children.append(
                _sanitize_node(child, page_id=page_id, element_ids=element_ids)
            )
        out[key] = {"children": children}
    return out or None


def _sanitize_state_overrides(
    node_type: str,
    raw: Any,
) -> dict[str, dict[str, Any]] | None:
    if not isinstance(raw, Mapping):
        return None

    out: dict[str, dict[str, Any]] = {}
    for key in _ALLOWED_UI_STATE_KEYS:
        entry = raw.get(key)
        if not isinstance(entry, Mapping):
            continue
        props = _sanitize_props(node_type, entry)
        if props is not None:
            out[key] = props
    return out or None


def _sanitize_node(
    node: Mapping[str, Any],
    *,
    page_id: str,
    element_ids: set[str],
) -> dict[str, Any]:
    node_type = node.get("type")
    if not isinstance(node_type, str) or node_type not in ALL_TYPES:
        raise ValueError(f"invalid FrameNode type: {node_type!r}")

    node_id = node.get("id")
    if not isinstance(node_id, str) or not node_id.strip():
        raise ValueError("FrameNode.id must be a non-empty string")

    out: dict[str, Any] = {"id": node_id.strip(), "type": node_type}

    bind = node.get("bindElementId")
    if bind is not None:
        if not isinstance(bind, str) or not bind.strip():
            raise ValueError("bindElementId must be a non-empty string when set")
        bind_id = bind.strip()
        if bind_id not in element_ids:
            raise ValueError(
                f"bindElementId {bind_id!r} not found on page {page_id!r}"
            )
        out["bindElementId"] = bind_id

    raw_children = node.get("children")
    if raw_children is not None:
        if not isinstance(raw_children, list):
            raise ValueError("FrameNode.children must be a list when set")
        children: list[dict[str, Any]] = []
        for child in raw_children:
            if not isinstance(child, Mapping):
                raise ValueError("FrameNode.children must contain objects")
            children.append(
                _sanitize_node(child, page_id=page_id, element_ids=element_ids)
            )
        if children:
            out["children"] = children

    if "layout" in node:
        layout = _sanitize_layout(node.get("layout"))
        if layout is not None:
            out["layout"] = layout

    if "props" in node:
        props = _sanitize_props(node_type, node.get("props"))
        if props is not None:
            out["props"] = props

    if "style" in node:
        style = _sanitize_style(node.get("style"))
        if style is not None:
            out["style"] = style

    if "stateVariants" in node:
        variants = _sanitize_state_variants(
            node.get("stateVariants"),
            page_id=page_id,
            element_ids=element_ids,
        )
        if variants is not None:
            out["stateVariants"] = variants

    if "stateOverrides" in node:
        overrides = _sanitize_state_overrides(node_type, node.get("stateOverrides"))
        if overrides is not None:
            out["stateOverrides"] = overrides

    # Unknown node keys are dropped by reconstructing from whitelist only.
    return out


def _assert_hierarchy(tree: Mapping[str, Any], layout_intent: str) -> None:
    if layout_intent == "admin":
        types = _collect_types(tree)
        missing = {"header", "sidebar", "main"} - types
        if missing:
            raise ValueError(
                f"admin hierarchy requires header+sidebar+main; missing {sorted(missing)}"
            )
        return

    types = _collect_types(tree)
    if "NavBar" in types:
        return

    sections = _count_type(tree, "section")
    footers = _count_type(tree, "footer")
    if sections >= 2 or (sections >= 1 and footers >= 1):
        return
    raise ValueError(
        "h5 hierarchy requires NavBar, or ≥2 section, or (≥1 section and ≥1 footer)"
    )


def validate_generated_document(
    doc: Mapping[str, Any],
    *,
    need_id: str,
    layout_intent: str,
) -> dict[str, Any]:
    """Validate generate-time ProtoDocument with FrameTree; return sanitized dict."""
    missing = _REQUIRED_DOC_KEYS - set(doc.keys())
    if missing:
        raise ValueError(f"missing keys: {sorted(missing)}")

    if str(doc.get("needId")) != need_id:
        raise ValueError("needId mismatch")

    intent = str(doc.get("layoutIntent") or "").strip().lower()
    if intent != layout_intent:
        raise ValueError(
            f"layoutIntent mismatch: expected {layout_intent!r}, got {intent!r}"
        )
    if layout_intent not in VIEWPORTS:
        raise ValueError(f"unsupported layout_intent: {layout_intent!r}")

    pages_raw = doc.get("pages")
    if not isinstance(pages_raw, list) or not pages_raw:
        raise ValueError("pages must be non-empty list")

    elements_raw = doc.get("elements")
    if not isinstance(elements_raw, list):
        raise ValueError("elements must be a list")

    page_ids: set[str] = set()
    for page in pages_raw:
        if not isinstance(page, Mapping):
            raise ValueError("pages entries must be objects")
        pid = page.get("id")
        if not isinstance(pid, str) or not pid.strip():
            raise ValueError("page.id must be a non-empty string")
        page_ids.add(pid.strip())

    elements: list[dict[str, Any]] = []
    elements_by_page: dict[str, set[str]] = {pid: set() for pid in page_ids}
    for el in elements_raw:
        if not isinstance(el, Mapping):
            raise ValueError("elements entries must be objects")
        el_id = el.get("id")
        page_id = el.get("pageId")
        if not isinstance(el_id, str) or not el_id.strip():
            raise ValueError("element.id must be a non-empty string")
        if not isinstance(page_id, str) or page_id not in page_ids:
            raise ValueError(f"element.pageId invalid: {page_id!r}")
        elements_by_page[page_id].add(el_id.strip())
        elements.append(dict(el))

    pages: list[dict[str, Any]] = []
    for page in pages_raw:
        if not isinstance(page, Mapping):
            raise ValueError("pages entries must be objects")
        pid = str(page["id"]).strip()
        tree = page.get("tree")
        if not isinstance(tree, Mapping):
            raise ValueError(f"page {pid!r} missing tree")
        sanitized_tree = _sanitize_node(
            tree,
            page_id=pid,
            element_ids=elements_by_page.get(pid, set()),
        )
        _assert_hierarchy(sanitized_tree, layout_intent)
        page_out = dict(page)
        page_out["id"] = pid
        page_out["tree"] = sanitized_tree
        pages.append(page_out)

    out = dict(doc)
    out["needId"] = need_id
    out["layoutIntent"] = layout_intent
    out["viewport"] = dict(VIEWPORTS[layout_intent])
    out["pages"] = pages
    out["elements"] = elements
    return out
