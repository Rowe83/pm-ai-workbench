from __future__ import annotations

import copy
from typing import Any, Dict, List, Mapping, Optional, Tuple


def strip_previous_snapshot(doc: Mapping[str, Any]) -> dict[str, Any]:
    """Deep-copy doc without nested previousSnapshot."""
    out = copy.deepcopy(dict(doc))
    out.pop("previousSnapshot", None)
    return out


def with_previous_snapshot(current: Mapping[str, Any]) -> dict[str, Any]:
    """Working doc whose previousSnapshot is a stripped copy of current."""
    working = strip_previous_snapshot(current)
    working["previousSnapshot"] = strip_previous_snapshot(current)
    return working


def find_node(
    tree: Mapping[str, Any], node_id: str
) -> Optional[dict[str, Any]]:
    if not isinstance(tree, Mapping):
        return None
    if str(tree.get("id") or "") == node_id:
        return dict(tree)
    for child in tree.get("children") or []:
        if isinstance(child, Mapping):
            found = find_node(child, node_id)
            if found is not None:
                return found
    return None


PATCH_CONTAINER_TYPES = frozenset({"section", "Card", "Container", "List"})


def find_first_section(tree: Mapping[str, Any]) -> Optional[dict[str, Any]]:
    """First section/Card/Container/List suitable as a tree-patch target (D1 + D2)."""
    if not isinstance(tree, Mapping):
        return None
    if tree.get("type") in PATCH_CONTAINER_TYPES:
        return dict(tree)
    for child in tree.get("children") or []:
        if isinstance(child, Mapping):
            found = find_first_section(child)
            if found is not None:
                return found
    return None


def find_first_list(tree: Mapping[str, Any]) -> Optional[dict[str, Any]]:
    """Depth-first first List node."""
    if not isinstance(tree, Mapping):
        return None
    if tree.get("type") == "List":
        return dict(tree)
    for child in tree.get("children") or []:
        if isinstance(child, Mapping):
            found = find_first_list(child)
            if found is not None:
                return found
    return None


def _node_contains_focus(
    node: Mapping[str, Any],
    *,
    focus_node_id: Optional[str],
    focus_element_id: Optional[str],
) -> bool:
    nid = str(node.get("id") or "")
    bind = node.get("bindElementId")
    if focus_node_id and nid == focus_node_id:
        return True
    if focus_element_id and bind == focus_element_id:
        return True
    for child in node.get("children") or []:
        if isinstance(child, Mapping) and _node_contains_focus(
            child,
            focus_node_id=focus_node_id,
            focus_element_id=focus_element_id,
        ):
            return True
    return False


def find_list_near_focus(
    tree: Mapping[str, Any],
    *,
    focus_node_id: Optional[str] = None,
    focus_element_id: Optional[str] = None,
) -> Optional[dict[str, Any]]:
    """Find List containing focus node/bind; else first List on page."""
    if not isinstance(tree, Mapping):
        return None

    def walk(node: Mapping[str, Any]) -> Optional[dict[str, Any]]:
        if node.get("type") == "List" and (
            (not focus_node_id and not focus_element_id)
            or _node_contains_focus(
                node,
                focus_node_id=focus_node_id,
                focus_element_id=focus_element_id,
            )
        ):
            if focus_node_id or focus_element_id:
                if _node_contains_focus(
                    node,
                    focus_node_id=focus_node_id,
                    focus_element_id=focus_element_id,
                ):
                    return dict(node)
            else:
                return dict(node)
        for child in node.get("children") or []:
            if isinstance(child, Mapping):
                found = walk(child)
                if found is not None:
                    return found
        return None

    if focus_node_id or focus_element_id:
        focused = walk(tree)
        if focused is not None:
            return focused
    return find_first_list(tree)


def _agreement_child_count(node: Mapping[str, Any]) -> int:
    return sum(
        1
        for child in (node.get("children") or [])
        if isinstance(child, Mapping) and child.get("type") == "AgreementRow"
    )


def find_agreement_parent_near_focus(
    tree: Mapping[str, Any],
    *,
    focus_node_id: Optional[str] = None,
    focus_element_id: Optional[str] = None,
) -> Optional[dict[str, Any]]:
    """Parent that already holds AgreementRow children (Card/List/Container…)."""
    if not isinstance(tree, Mapping):
        return None

    focused: Optional[dict[str, Any]] = None
    fallback: Optional[dict[str, Any]] = None

    def walk(node: Mapping[str, Any]) -> None:
        nonlocal focused, fallback
        if _agreement_child_count(node) > 0:
            if focus_node_id or focus_element_id:
                if _node_contains_focus(
                    node,
                    focus_node_id=focus_node_id,
                    focus_element_id=focus_element_id,
                ):
                    focused = dict(node)
                    return
            if fallback is None:
                fallback = dict(node)
        for child in node.get("children") or []:
            if isinstance(child, Mapping):
                walk(child)
                if focused is not None:
                    return

    walk(tree)
    if focused is not None:
        return focused
    return fallback


def find_list_item_index(
    list_node: Mapping[str, Any],
    *,
    focus_node_id: Optional[str] = None,
    focus_element_id: Optional[str] = None,
    one_based_index: Optional[int] = None,
) -> Optional[int]:
    """Resolve which ListItem child index to operate on."""
    children = [
        child
        for child in (list_node.get("children") or [])
        if isinstance(child, Mapping) and child.get("type") == "ListItem"
    ]
    if not children:
        # Fall back to all children if List mixes types.
        children = [
            child
            for child in (list_node.get("children") or [])
            if isinstance(child, Mapping)
        ]
    if not children:
        return None

    if one_based_index is not None:
        idx = one_based_index - 1
        if 0 <= idx < len(children):
            # Map ListItem-only index back onto full children list.
            target_id = str(children[idx].get("id") or "")
            for full_idx, child in enumerate(list_node.get("children") or []):
                if isinstance(child, Mapping) and str(child.get("id") or "") == target_id:
                    return full_idx
        return None

    for full_idx, child in enumerate(list_node.get("children") or []):
        if not isinstance(child, Mapping):
            continue
        nid = str(child.get("id") or "")
        bind = child.get("bindElementId")
        if focus_node_id and nid == focus_node_id:
            return full_idx
        if focus_element_id and bind == focus_element_id:
            return full_idx
    return None


def find_first_bound_leaf(
    tree: Mapping[str, Any],
) -> Optional[Tuple[str, str]]:
    """Return (node_id, bindElementId) for first leaf with bindElementId."""
    if not isinstance(tree, Mapping):
        return None
    bind = tree.get("bindElementId")
    children = tree.get("children") or []
    if bind and isinstance(bind, str) and not children:
        return str(tree.get("id") or ""), bind
    if bind and isinstance(bind, str) and tree.get("type") not in {
        "stack",
        "header",
        "sidebar",
        "main",
        "section",
        "footer",
    }:
        return str(tree.get("id") or ""), bind
    for child in children:
        if isinstance(child, Mapping):
            found = find_first_bound_leaf(child)
            if found is not None:
                return found
    # Prefer bind on any descendant even if node has children empty of binds
    if bind and isinstance(bind, str):
        return str(tree.get("id") or ""), bind
    return None


def _replace_in_tree(
    node: Mapping[str, Any], target_id: str, new_subtree: Mapping[str, Any]
) -> Tuple[dict[str, Any], bool]:
    if str(node.get("id") or "") == target_id:
        replacement = copy.deepcopy(dict(new_subtree))
        replacement["id"] = target_id
        return replacement, True
    out = dict(node)
    children = node.get("children")
    if not isinstance(children, list):
        return out, False
    new_children: List[Any] = []
    replaced = False
    for child in children:
        if not isinstance(child, Mapping):
            new_children.append(child)
            continue
        child_out, child_hit = _replace_in_tree(child, target_id, new_subtree)
        new_children.append(child_out)
        replaced = replaced or child_hit
    if replaced:
        out["children"] = new_children
    return out, replaced


def apply_tree_replace(
    tree: Mapping[str, Any], target_id: str, new_subtree: Mapping[str, Any]
) -> dict[str, Any]:
    """Replace node with id=target_id; keep target_id as root id of replacement."""
    if find_node(tree, target_id) is None:
        raise ValueError(f"targetNodeId {target_id!r} not in tree")
    out, hit = _replace_in_tree(tree, target_id, new_subtree)
    if not hit:
        raise ValueError(f"targetNodeId {target_id!r} not in tree")
    return out


def _remove_from_children(
    children: List[Any], target_id: str
) -> Tuple[List[Any], bool]:
    kept: List[Any] = []
    removed = False
    for child in children:
        if isinstance(child, Mapping) and str(child.get("id") or "") == target_id:
            removed = True
            continue
        kept.append(child)
    return kept, removed


def _remove_in_tree(
    node: Mapping[str, Any], target_id: str
) -> Tuple[dict[str, Any], bool]:
    out = dict(node)
    children = node.get("children")
    if not isinstance(children, list):
        return out, False
    new_children, removed_here = _remove_from_children(children, target_id)
    if removed_here:
        out["children"] = new_children
        return out, True
    rebuilt: List[Any] = []
    removed = False
    for child in children:
        if not isinstance(child, Mapping):
            rebuilt.append(child)
            continue
        child_out, child_hit = _remove_in_tree(child, target_id)
        rebuilt.append(child_out)
        removed = removed or child_hit
    if removed:
        out["children"] = rebuilt
    return out, removed


def apply_tree_remove(tree: Mapping[str, Any], target_id: str) -> dict[str, Any]:
    """Remove target from parent's children. Cannot delete page root."""
    root_id = str(tree.get("id") or "")
    if root_id == target_id:
        raise ValueError("cannot delete page tree root")
    if find_node(tree, target_id) is None:
        raise ValueError(f"targetNodeId {target_id!r} not in tree")
    out, hit = _remove_in_tree(tree, target_id)
    if not hit:
        raise ValueError(f"targetNodeId {target_id!r} not in tree")
    if not isinstance(out, dict) or not out.get("id"):
        raise ValueError("cannot leave empty tree")
    return out


def apply_elements_delta(
    document: Dict[str, Any],
    delta: Optional[Mapping[str, Any]],
    *,
    page_ids: set[str],
) -> None:
    """Mutate document['elements'] in place: removeIds then upsert."""
    if not delta:
        return
    elements = [
        e
        for e in list(document.get("elements") or [])
        if isinstance(e, dict) and e.get("id")
    ]
    remove_ids = set(delta.get("removeIds") or [])
    if remove_ids:
        elements = [e for e in elements if e.get("id") not in remove_ids]
    by_id = {e["id"]: e for e in elements}
    for item in delta.get("upsert") or []:
        if not isinstance(item, Mapping):
            raise ValueError("elementsDelta.upsert entries must be objects")
        el_id = item.get("id")
        page_id = item.get("pageId")
        if not isinstance(el_id, str) or not el_id.strip():
            raise ValueError("upsert element.id required")
        if not isinstance(page_id, str) or page_id not in page_ids:
            raise ValueError(f"upsert element.pageId invalid: {page_id!r}")
        by_id[el_id] = dict(item)
    document["elements"] = list(by_id.values())


def collect_node_ids(tree: Mapping[str, Any]) -> set[str]:
    ids: set[str] = set()
    if not isinstance(tree, Mapping):
        return ids
    nid = tree.get("id")
    if isinstance(nid, str) and nid.strip():
        ids.add(nid.strip())
    for child in tree.get("children") or []:
        if isinstance(child, Mapping):
            ids |= collect_node_ids(child)
    return ids
