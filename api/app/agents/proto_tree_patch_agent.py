from __future__ import annotations

import copy
import json
import re
import textwrap
import uuid
from pathlib import Path
from typing import Any, Dict, List, Mapping, Optional

from app.agents.gateway import AiGatewayAdapter
from app.agents.proto_tree_ops import (
    PATCH_CONTAINER_TYPES,
    find_agreement_parent_near_focus,
    find_first_bound_leaf,
    find_first_section,
    find_list_item_index,
    find_list_near_focus,
)
from app.config import get_settings

_REPO_ROOT = Path(__file__).resolve().parents[3]
PROTO_TREE_PATCH_PROMPT_PATH = (
    _REPO_ROOT / "services" / "ai_engine" / "prompts" / "proto_tree_patch.yaml"
)

STUB_ASSISTANT_TEXT = "已按你的描述调整了页面结构。"
STUB_CHANGE_TEXT = "AI 调整了页面结构"
STUB_MARK_TEXT = "【结构已改】"


def _parse_system_block(text: str) -> str:
    lines = text.splitlines()
    for index, line in enumerate(lines):
        if not line.startswith("system:"):
            continue
        header = line[len("system:") :].strip()
        if header not in ("|", "|-", "|+", ">", ">-", ">+"):
            inline = header.strip("\"'")
            if inline:
                return inline
            raise ValueError("proto_tree_patch prompt: `system` must be a block scalar")
        block: List[str] = []
        for body in lines[index + 1 :]:
            if body.strip() and not body[0].isspace():
                break
            block.append(body)
        system = textwrap.dedent("\n".join(block)).strip()
        if system:
            return system
        break
    raise ValueError("proto_tree_patch prompt: missing non-empty `system` field")


def load_proto_tree_patch_system_prompt() -> str:
    # Read each call so prompt yaml edits apply without restarting uvicorn.
    raw = PROTO_TREE_PATCH_PROMPT_PATH.read_text(encoding="utf-8")
    return _parse_system_block(raw)


_ADD_LIST_ITEM_RE = re.compile(
    r"(新增|添加|插入|加一?[个项行]?).{0,8}(列表项|列表|一项|一行|条目)|列表里加|加到列表"
)
_DELETE_LIST_ITEM_RE = re.compile(
    r"(删除|删掉|去掉|移除).{0,6}(列表项|这一项|这项|该项|第\s*\d+\s*项|一行|一项)"
)
_COPY_LIST_ITEM_RE = re.compile(r"(复制|拷贝|再来一[个项行]).{0,6}(列表项|这一项|这项|该项|一行|一项)?")
_MOVE_LIST_ITEM_RE = re.compile(
    r"(移到|挪到|排到|放到|置顶|置底|上移|下移).{0,8}(第\s*\d+|第一|最后|顶|底)?"
)
_LAYOUT_RE = re.compile(
    r"间距|空隙|gap|对齐|排版|布局|padding|margin|更疏|更紧|松一点|紧一点"
)


def wants_add_list_item(message: str) -> bool:
    text = (message or "").strip()
    if not text:
        return False
    if _ADD_LIST_ITEM_RE.search(text):
        return True
    # Short phrasing common when a ListItem is already focused.
    return bool(
        re.search(r"(加一条|加一项|加一行|新增一条|添加一条|再加一条)", text)
    )


def wants_add_agreement_row(message: str) -> bool:
    text = (message or "").strip()
    if not text or "协议" not in text:
        return False
    if re.search(r"(改成|改为|变成|设为|标记为?)", text) and not wants_add_list_item(
        text
    ):
        return False
    return wants_add_list_item(text) or bool(
        re.search(r"(加|新增|添加|插入).{0,12}协议", text)
    )


def _wants_add_list_item(message: str) -> bool:
    return wants_add_list_item(message)


def _count_list_items(list_node: Mapping[str, Any]) -> int:
    return sum(
        1
        for child in (list_node.get("children") or [])
        if isinstance(child, Mapping) and child.get("type") == "ListItem"
    )


def _count_agreement_rows(parent: Mapping[str, Any]) -> int:
    return sum(
        1
        for child in (parent.get("children") or [])
        if isinstance(child, Mapping) and child.get("type") == "AgreementRow"
    )


def repair_add_list_item_if_needed(
    document: Mapping[str, Any],
    tree: Mapping[str, Any],
    page: Mapping[str, Any],
    agent_out: Mapping[str, Any],
    *,
    message: str,
    focus_node_id: Optional[str],
    focus_element_id: Optional[str],
) -> Dict[str, Any]:
    """If live model fakes an add, replace with real AgreementRow / ListItem append."""
    if wants_add_agreement_row(message):
        return _repair_add_agreement_row_if_needed(
            document,
            tree,
            page,
            agent_out,
            message=message,
            focus_node_id=focus_node_id,
            focus_element_id=focus_element_id,
        )

    if not wants_add_list_item(message):
        return dict(agent_out)

    list_node = find_list_near_focus(
        tree,
        focus_node_id=focus_node_id,
        focus_element_id=focus_element_id,
    )
    if list_node is None:
        return dict(agent_out)

    before_count = _count_list_items(list_node)
    target_id = str(agent_out.get("targetNodeId") or "").strip()
    new_subtree = agent_out.get("newSubtree")

    from app.agents.proto_tree_ops import find_node

    target = find_node(tree, target_id) if target_id else None
    fake = False
    if target is not None and target.get("type") == "ListItem":
        fake = True
    elif isinstance(new_subtree, dict) and new_subtree.get("type") == "ListItem":
        fake = True
    elif isinstance(new_subtree, dict) and new_subtree.get("type") == "List":
        after_count = _count_list_items(new_subtree)
        if after_count <= before_count:
            fake = True
    elif new_subtree is None:
        fake = True

    if not fake:
        return dict(agent_out)

    return _stub_add_list_item(
        document,
        tree,
        page,
        message=message,
        focus_node_id=focus_node_id,
        focus_element_id=focus_element_id,
    )


def _repair_add_agreement_row_if_needed(
    document: Mapping[str, Any],
    tree: Mapping[str, Any],
    page: Mapping[str, Any],
    agent_out: Mapping[str, Any],
    *,
    message: str,
    focus_node_id: Optional[str],
    focus_element_id: Optional[str],
) -> Dict[str, Any]:
    parent = find_agreement_parent_near_focus(
        tree,
        focus_node_id=focus_node_id,
        focus_element_id=focus_element_id,
    )
    if parent is None:
        parent = find_list_near_focus(
            tree,
            focus_node_id=focus_node_id,
            focus_element_id=focus_element_id,
        )

    new_subtree = agent_out.get("newSubtree")
    before_count = _count_agreement_rows(parent) if parent else 0
    before_ids = {
        str(child.get("id"))
        for child in ((parent or {}).get("children") or [])
        if isinstance(child, Mapping)
    }

    fake = False
    if not isinstance(new_subtree, dict):
        fake = True
    elif new_subtree.get("type") in {"ListItem", "AgreementRow"}:
        fake = True
    else:
        after_count = _count_agreement_rows(new_subtree)
        if after_count <= before_count:
            fake = True
        for child in new_subtree.get("children") or []:
            if not isinstance(child, Mapping):
                continue
            if str(child.get("id")) in before_ids:
                continue
            if child.get("type") == "ListItem":
                fake = True
                break

    if not fake:
        return dict(agent_out)

    return _stub_add_agreement_row(
        document,
        tree,
        page,
        message=message,
        focus_node_id=focus_node_id,
        focus_element_id=focus_element_id,
    )


def _wants_delete_list_item(message: str) -> bool:
    return bool(_DELETE_LIST_ITEM_RE.search((message or "").strip()))


def _wants_copy_list_item(message: str) -> bool:
    return bool(_COPY_LIST_ITEM_RE.search((message or "").strip()))


def _wants_move_list_item(message: str) -> bool:
    text = (message or "").strip()
    if not text:
        return False
    if _MOVE_LIST_ITEM_RE.search(text):
        return True
    return bool(re.search(r"第\s*\d+\s*(位|项)", text) and re.search(r"移|排|放|调", text))


def _wants_layout(message: str) -> bool:
    return bool(_LAYOUT_RE.search((message or "").strip()))


def _extract_list_item_label(message: str, *, default: str = "新列表项") -> str:
    text = (message or "").strip()
    if not text:
        return default

    book = re.search(r"《([^》]+)》", text)
    if book:
        inner = book.group(1).strip()
        if inner:
            return f"《{inner}》"

    quoted = re.search(r"[「“\"']([^」”\"']+)[」”\"']", text)
    if quoted:
        label = quoted.group(1).strip()
        if label:
            return label

    # Strip leading context + add phrase so「加一条补充协议」→「补充协议」(not「条补充协议」).
    rest = re.sub(
        r"^(?:在.{0,16}?)?(?:新增|添加|插入|再加|多加|加)"
        r"(?:一)?"
        r"(?:[个项行条])?"
        r"(?:协议|列表项|列表|数据|一项|一行|一条|条目)?"
        r"\s*",
        "",
        text,
    ).strip()
    rest = re.sub(r"^[：:\s]+", "", rest).strip()
    if rest and rest not in {
        "协议",
        "列表",
        "列表项",
        "数据",
        "一项",
        "一行",
        "一条",
        "条目",
        "行",
        "项",
        "条",
        "个",
    }:
        return rest
    return default


def _extract_one_based_index(message: str) -> Optional[int]:
    text = (message or "").strip()
    if re.search(r"第一|置顶|最前", text):
        return 1
    if re.search(r"最后|置底|末尾", text):
        return -1
    match = re.search(r"第\s*(\d+)\s*(?:位|项|行)?", text)
    if match:
        return int(match.group(1))
    return None


def _cn_index_word(index: Optional[int]) -> str:
    if index is None:
        return ""
    mapping = {1: "一", 2: "二", 3: "三", 4: "四", 5: "五"}
    return mapping.get(index, str(index))


def _page_by_id(
    document: Mapping[str, Any], page_id: Optional[str]
) -> Optional[dict[str, Any]]:
    pages = document.get("pages")
    if not isinstance(pages, list):
        return None
    if page_id:
        for page in pages:
            if isinstance(page, dict) and page.get("id") == page_id:
                return page
    for page in pages:
        if isinstance(page, dict):
            return page
    return None


def _find_page_for_node(
    document: Mapping[str, Any], node_id: str
) -> Optional[dict[str, Any]]:
    from app.agents.proto_tree_ops import find_node

    for page in document.get("pages") or []:
        if not isinstance(page, dict):
            continue
        tree = page.get("tree")
        if isinstance(tree, Mapping) and find_node(tree, node_id) is not None:
            return page
    return None


def _resolve_page(
    document: Mapping[str, Any],
    *,
    focus_node_id: Optional[str],
    focus_element_id: Optional[str],
    page_id: Optional[str],
) -> Optional[dict[str, Any]]:
    if page_id:
        return _page_by_id(document, page_id)
    if focus_node_id:
        found = _find_page_for_node(document, focus_node_id)
        if found is not None:
            return found
    if focus_element_id:
        for el in document.get("elements") or []:
            if isinstance(el, dict) and el.get("id") == focus_element_id:
                return _page_by_id(document, str(el.get("pageId") or ""))
    return _page_by_id(document, None)


def _list_children(list_node: Mapping[str, Any]) -> List[dict[str, Any]]:
    return [
        copy.deepcopy(child)
        for child in (list_node.get("children") or [])
        if isinstance(child, dict)
    ]


def _resolve_item_index(
    list_node: Mapping[str, Any],
    *,
    message: str,
    focus_node_id: Optional[str],
    focus_element_id: Optional[str],
    default_to_last: bool = False,
) -> Optional[int]:
    one_based = _extract_one_based_index(message)
    if one_based == -1:
        children = _list_children(list_node)
        return len(children) - 1 if children else None
    idx = find_list_item_index(
        list_node,
        focus_node_id=focus_node_id,
        focus_element_id=focus_element_id,
        one_based_index=one_based if one_based and one_based > 0 else None,
    )
    if idx is not None:
        return idx
    if default_to_last:
        children = _list_children(list_node)
        return len(children) - 1 if children else None
    return None


def _insert_index_from_message(
    message: str, child_count: int, *, default_append: bool = True
) -> int:
    one_based = _extract_one_based_index(message)
    if one_based == -1:
        return child_count
    if one_based is not None and one_based > 0:
        return max(0, min(child_count, one_based - 1))
    return child_count if default_append else 0


def _stub_add_agreement_row(
    document: Mapping[str, Any],
    tree: Mapping[str, Any],
    page: Mapping[str, Any],
    *,
    message: str,
    focus_node_id: Optional[str],
    focus_element_id: Optional[str],
) -> Dict[str, Any]:
    parent = find_agreement_parent_near_focus(
        tree,
        focus_node_id=focus_node_id,
        focus_element_id=focus_element_id,
    )
    if parent is None:
        parent = find_list_near_focus(
            tree,
            focus_node_id=focus_node_id,
            focus_element_id=focus_element_id,
        )
    if parent is None:
        section = find_first_section(tree)
        if section is None:
            raise ValueError("no container to append AgreementRow")
        parent = section

    title = _extract_list_item_label(message, default="新协议")
    parent_id = str(parent.get("id") or "agreements")
    item_id = f"{parent_id}-agr-{uuid.uuid4().hex[:6]}"
    element_id = f"el-{item_id}"
    page_id = str(page.get("id") or "")

    siblings = [
        child
        for child in (parent.get("children") or [])
        if isinstance(child, Mapping) and child.get("type") == "AgreementRow"
    ]
    sibling = siblings[-1] if siblings else None
    chrome_src = None
    for candidate in siblings:
        if isinstance(candidate.get("style"), dict) or isinstance(
            candidate.get("layout"), dict
        ):
            chrome_src = candidate
            break
    if chrome_src is None:
        chrome_src = sibling

    sibling_props = (
        dict(sibling.get("props") or {}) if isinstance(sibling, Mapping) else {}
    )
    tag = sibling_props.get("tag") if isinstance(sibling_props.get("tag"), str) else "必读"
    if not str(tag).strip():
        tag = "必读"

    new_item: Dict[str, Any] = {
        "id": item_id,
        "type": "AgreementRow",
        "bindElementId": element_id,
        "props": {
            "title": title,
            "tag": tag,
            "statusText": "待阅读",
            "statusTone": "primary",
        },
    }
    if isinstance(chrome_src, Mapping) and (
        isinstance(chrome_src.get("layout"), dict)
        or isinstance(chrome_src.get("style"), dict)
    ):
        if isinstance(chrome_src.get("layout"), dict):
            new_item["layout"] = copy.deepcopy(chrome_src["layout"])
        if isinstance(chrome_src.get("style"), dict):
            new_item["style"] = copy.deepcopy(chrome_src["style"])
    else:
        new_item["layout"] = {
            "direction": "row",
            "align": "center",
            "justify": "between",
            "padding": "10px 12px",
        }
        new_item["style"] = {"background": "#F7F8FA", "borderRadius": "8px"}

    new_subtree = copy.deepcopy(parent)
    children = list(new_subtree.get("children") or [])
    insert_at = len(children)
    for idx in range(len(children) - 1, -1, -1):
        child = children[idx]
        if isinstance(child, Mapping) and child.get("type") == "AgreementRow":
            insert_at = idx + 1
            break
    children.insert(insert_at, new_item)
    new_subtree["children"] = children
    new_subtree["id"] = parent_id

    return {
        "targetNodeId": parent_id,
        "newSubtree": new_subtree,
        "elementsDelta": {
            "upsert": [
                {
                    "id": element_id,
                    "pageId": page_id,
                    "name": title[:24],
                    "role": "other",
                    "docClauseId": None,
                    "props": {
                        "text": title,
                        "title": title,
                        "tag": tag,
                        "statusText": "待阅读",
                    },
                }
            ],
            "removeIds": [],
        },
        "change_text": f"新增协议「{title}」",
        "assistant_text": f"已新增协议行「{title}」（{tag} / 待阅读），样式与现有协议列表一致。",
    }


def _stub_add_list_item(
    document: Mapping[str, Any],
    tree: Mapping[str, Any],
    page: Mapping[str, Any],
    *,
    message: str,
    focus_node_id: Optional[str],
    focus_element_id: Optional[str],
) -> Dict[str, Any]:
    list_node = find_list_near_focus(
        tree,
        focus_node_id=focus_node_id,
        focus_element_id=focus_element_id,
    )
    if list_node is None:
        raise ValueError("no List to append")

    label = _extract_list_item_label(message)
    list_id = str(list_node.get("id") or "list")
    item_id = f"{list_id}-item-{uuid.uuid4().hex[:6]}"
    element_id = f"el-{item_id}"
    page_id = str(page.get("id") or "")

    new_item = {
        "id": item_id,
        "type": "ListItem",
        "bindElementId": element_id,
        "props": {"text": label, "title": label},
    }
    new_subtree = copy.deepcopy(list_node)
    children = _list_children(new_subtree)
    insert_at = _insert_index_from_message(message, len(children))
    children.insert(insert_at, new_item)
    new_subtree["children"] = children
    new_subtree["id"] = list_id

    pos_note = (
        f"第{_cn_index_word(insert_at + 1)}位"
        if insert_at < len(children) - 1 or _extract_one_based_index(message)
        else "末尾"
    )
    return {
        "targetNodeId": list_id,
        "newSubtree": new_subtree,
        "elementsDelta": {
            "upsert": [
                {
                    "id": element_id,
                    "pageId": page_id,
                    "name": label[:24],
                    "role": "other",
                    "docClauseId": None,
                    "props": {"text": label},
                }
            ],
            "removeIds": [],
        },
        "change_text": f"新增列表项「{label}」",
        "assistant_text": f"已在列表{pos_note}新增「{label}」，原有列表项均保留。",
    }


def _stub_delete_list_item(
    tree: Mapping[str, Any],
    *,
    message: str,
    focus_node_id: Optional[str],
    focus_element_id: Optional[str],
) -> Dict[str, Any]:
    list_node = find_list_near_focus(
        tree,
        focus_node_id=focus_node_id,
        focus_element_id=focus_element_id,
    )
    if list_node is None:
        raise ValueError("no List to delete from")

    idx = _resolve_item_index(
        list_node,
        message=message,
        focus_node_id=focus_node_id,
        focus_element_id=focus_element_id,
        default_to_last=True,
    )
    if idx is None:
        raise ValueError("no ListItem to delete")

    list_id = str(list_node.get("id") or "list")
    children = _list_children(list_node)
    removed = children.pop(idx)
    remove_ids: List[str] = []
    bind = removed.get("bindElementId")
    if isinstance(bind, str) and bind.strip():
        remove_ids.append(bind.strip())
    label = str(
        (removed.get("props") or {}).get("title")
        or (removed.get("props") or {}).get("text")
        or removed.get("id")
        or "列表项"
    )

    new_subtree = copy.deepcopy(list_node)
    new_subtree["children"] = children
    new_subtree["id"] = list_id
    return {
        "targetNodeId": list_id,
        "newSubtree": new_subtree,
        "elementsDelta": {"upsert": [], "removeIds": remove_ids},
        "change_text": f"删除列表项「{label}」",
        "assistant_text": f"已删除列表项「{label}」，其余项顺序保持不变。",
    }


def _stub_copy_list_item(
    page: Mapping[str, Any],
    tree: Mapping[str, Any],
    *,
    message: str,
    focus_node_id: Optional[str],
    focus_element_id: Optional[str],
) -> Dict[str, Any]:
    list_node = find_list_near_focus(
        tree,
        focus_node_id=focus_node_id,
        focus_element_id=focus_element_id,
    )
    if list_node is None:
        raise ValueError("no List to copy in")

    idx = _resolve_item_index(
        list_node,
        message=message,
        focus_node_id=focus_node_id,
        focus_element_id=focus_element_id,
        default_to_last=True,
    )
    if idx is None:
        raise ValueError("no ListItem to copy")

    list_id = str(list_node.get("id") or "list")
    children = _list_children(list_node)
    source = children[idx]
    clone = copy.deepcopy(source)
    clone_id = f"{list_id}-item-{uuid.uuid4().hex[:6]}"
    element_id = f"el-{clone_id}"
    clone["id"] = clone_id
    clone["bindElementId"] = element_id
    props = dict(clone.get("props") or {})
    label = str(props.get("title") or props.get("text") or "列表项")
    if isinstance(props.get("title"), str):
        props["title"] = f"{props['title']}（副本）"
    if isinstance(props.get("text"), str):
        props["text"] = f"{props['text']}（副本）"
    clone["props"] = props
    children.insert(idx + 1, clone)

    new_subtree = copy.deepcopy(list_node)
    new_subtree["children"] = children
    new_subtree["id"] = list_id
    return {
        "targetNodeId": list_id,
        "newSubtree": new_subtree,
        "elementsDelta": {
            "upsert": [
                {
                    "id": element_id,
                    "pageId": str(page.get("id") or ""),
                    "name": str(props.get("title") or props.get("text") or label)[:24],
                    "role": "other",
                    "docClauseId": None,
                    "props": {"text": str(props.get("text") or label)},
                }
            ],
            "removeIds": [],
        },
        "change_text": f"复制列表项「{label}」",
        "assistant_text": f"已复制「{label}」并插入到原项下方。",
    }


def _stub_move_list_item(
    tree: Mapping[str, Any],
    *,
    message: str,
    focus_node_id: Optional[str],
    focus_element_id: Optional[str],
) -> Dict[str, Any]:
    list_node = find_list_near_focus(
        tree,
        focus_node_id=focus_node_id,
        focus_element_id=focus_element_id,
    )
    if list_node is None:
        raise ValueError("no List to reorder")

    # Prefer focus for source; fall back to explicit "第N项" only when no focus.
    source_idx = find_list_item_index(
        list_node,
        focus_node_id=focus_node_id,
        focus_element_id=focus_element_id,
    )
    if source_idx is None:
        source_idx = _resolve_item_index(
            list_node,
            message=message,
            focus_node_id=None,
            focus_element_id=None,
            default_to_last=False,
        )
    if source_idx is None:
        raise ValueError("no ListItem to move")

    children = _list_children(list_node)
    item = children.pop(source_idx)
    label = str(
        (item.get("props") or {}).get("title")
        or (item.get("props") or {}).get("text")
        or item.get("id")
        or "列表项"
    )

    dest_one_based = _extract_one_based_index(message)
    if dest_one_based == -1 or re.search(r"置底|最后|末尾", message or ""):
        dest_idx = len(children)
    elif dest_one_based is not None and dest_one_based > 0:
        dest_idx = max(0, min(len(children), dest_one_based - 1))
    elif re.search(r"上移", message or ""):
        dest_idx = max(0, source_idx - 1)
    elif re.search(r"下移", message or ""):
        dest_idx = min(len(children), source_idx + 1)
    else:
        dest_idx = 0

    children.insert(dest_idx, item)
    list_id = str(list_node.get("id") or "list")
    new_subtree = copy.deepcopy(list_node)
    new_subtree["children"] = children
    new_subtree["id"] = list_id
    return {
        "targetNodeId": list_id,
        "newSubtree": new_subtree,
        "elementsDelta": {"upsert": [], "removeIds": []},
        "change_text": f"移动列表项「{label}」",
        "assistant_text": f"已将「{label}」移到第{_cn_index_word(dest_idx + 1)}位。",
    }


def _bump_gap(layout: Mapping[str, Any] | None, *, larger: bool) -> dict[str, Any]:
    out = dict(layout or {})
    current = out.get("gap")
    value = 12
    if isinstance(current, (int, float)):
        value = int(current)
    elif isinstance(current, str):
        match = re.search(r"(\d+)", current)
        if match:
            value = int(match.group(1))
    out["gap"] = min(32, value + 4) if larger else max(0, value - 4)
    return out


def _stub_layout(
    tree: Mapping[str, Any],
    *,
    message: str,
    focus_node_id: Optional[str],
    focus_element_id: Optional[str],
) -> Dict[str, Any]:
    section = None
    list_node = find_list_near_focus(
        tree,
        focus_node_id=focus_node_id,
        focus_element_id=focus_element_id,
    )
    if list_node is not None and re.search(r"列表|项|行", message or ""):
        section = list_node
    if section is None and focus_node_id:
        from app.agents.proto_tree_ops import find_node

        candidate = find_node(tree, focus_node_id)
        if candidate is not None and candidate.get("type") in PATCH_CONTAINER_TYPES:
            section = candidate
    if section is None:
        section = find_first_section(tree)
    if section is None and list_node is not None:
        section = list_node
    if section is None:
        raise ValueError("no container for layout patch")

    larger = not bool(re.search(r"紧|小|少|缩小", message or ""))
    new_subtree = copy.deepcopy(section)
    layout = _bump_gap(new_subtree.get("layout"), larger=larger)
    if re.search(r"对齐|居中", message or ""):
        layout["align"] = "center"
        if "justify" not in layout:
            layout["justify"] = "center"
    new_subtree["layout"] = layout
    new_subtree["id"] = str(section.get("id") or "")
    gap = layout.get("gap")
    return {
        "targetNodeId": str(section.get("id") or ""),
        "newSubtree": new_subtree,
        "elementsDelta": {"upsert": [], "removeIds": []},
        "change_text": "调整区块间距" if not re.search(r"对齐", message or "") else "调整对齐",
        "assistant_text": (
            f"已将区块 gap 调整为 {gap}。"
            if not re.search(r"对齐", message or "")
            else f"已将区块设为居中对齐，并保持 gap={gap}。"
        ),
    }


def _stub_patch(
    document: Mapping[str, Any],
    *,
    message: str,
    focus_node_id: Optional[str],
    focus_element_id: Optional[str],
    page_id: Optional[str],
) -> Dict[str, Any]:
    page = _resolve_page(
        document,
        focus_node_id=focus_node_id,
        focus_element_id=focus_element_id,
        page_id=page_id,
    )
    if page is None:
        raise ValueError("no page")
    tree = page.get("tree")
    if not isinstance(tree, Mapping):
        raise ValueError("no tree")

    if wants_add_agreement_row(message):
        return _stub_add_agreement_row(
            document,
            tree,
            page,
            message=message,
            focus_node_id=focus_node_id,
            focus_element_id=focus_element_id,
        )
    if _wants_add_list_item(message):
        return _stub_add_list_item(
            document,
            tree,
            page,
            message=message,
            focus_node_id=focus_node_id,
            focus_element_id=focus_element_id,
        )
    if _wants_delete_list_item(message):
        return _stub_delete_list_item(
            tree,
            message=message,
            focus_node_id=focus_node_id,
            focus_element_id=focus_element_id,
        )
    if _wants_copy_list_item(message):
        return _stub_copy_list_item(
            page,
            tree,
            message=message,
            focus_node_id=focus_node_id,
            focus_element_id=focus_element_id,
        )
    if _wants_move_list_item(message):
        return _stub_move_list_item(
            tree,
            message=message,
            focus_node_id=focus_node_id,
            focus_element_id=focus_element_id,
        )
    if _wants_layout(message):
        return _stub_layout(
            tree,
            message=message,
            focus_node_id=focus_node_id,
            focus_element_id=focus_element_id,
        )

    section = None
    if focus_node_id:
        from app.agents.proto_tree_ops import find_node

        candidate = find_node(tree, focus_node_id)
        if candidate is not None and candidate.get("type") in PATCH_CONTAINER_TYPES:
            section = candidate
    if section is None:
        section = find_first_section(tree)
    if section is None:
        raise ValueError("no section to patch")

    new_subtree = copy.deepcopy(section)
    children = list(new_subtree.get("children") or [])
    marker_id = f"{section['id']}-mark"
    children.append({"id": marker_id, "type": "spacer"})
    new_subtree["children"] = children
    new_subtree["id"] = section["id"]

    elements_delta: Dict[str, Any] = {"upsert": [], "removeIds": []}
    bound = find_first_bound_leaf(section)
    if bound is not None:
        _node_id, bind_id = bound
        existing = None
        for el in document.get("elements") or []:
            if isinstance(el, dict) and el.get("id") == bind_id:
                existing = dict(el)
                break
        if existing is not None:
            props = dict(existing.get("props") or {})
            props["text"] = STUB_MARK_TEXT
            existing["props"] = props
            elements_delta["upsert"] = [existing]

    return {
        "targetNodeId": str(section["id"]),
        "newSubtree": new_subtree,
        "elementsDelta": elements_delta,
        "change_text": STUB_CHANGE_TEXT,
        "assistant_text": STUB_ASSISTANT_TEXT,
    }


def _validate_agent_out(raw: Mapping[str, Any]) -> dict[str, Any]:
    required = ("targetNodeId", "newSubtree", "change_text", "assistant_text")
    for key in required:
        if key not in raw:
            raise ValueError(f"missing {key}")
    target = raw.get("targetNodeId")
    if not isinstance(target, str) or not target.strip():
        raise ValueError("targetNodeId must be non-empty string")
    new_subtree = raw.get("newSubtree")
    if new_subtree is not None and not isinstance(new_subtree, dict):
        raise ValueError("newSubtree must be object or null")
    delta = raw.get("elementsDelta")
    if delta is not None and not isinstance(delta, dict):
        raise ValueError("elementsDelta must be object when set")
    return {
        "targetNodeId": target.strip(),
        "newSubtree": new_subtree,
        "elementsDelta": delta or {"upsert": [], "removeIds": []},
        "change_text": str(raw.get("change_text") or ""),
        "assistant_text": str(raw.get("assistant_text") or ""),
    }


class ProtoTreePatchAgent:
    def __init__(self, gateway: Optional[AiGatewayAdapter] = None) -> None:
        self.gateway = gateway
        self._settings = get_settings()

    def _gateway(self) -> AiGatewayAdapter:
        if self.gateway is not None:
            return self.gateway
        from app.agents.gateway import get_ai_gateway

        return get_ai_gateway()

    def patch(
        self,
        *,
        document: Mapping[str, Any],
        message: str,
        focus_node_id: Optional[str] = None,
        focus_element_id: Optional[str] = None,
        page_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        mode = (self._settings.pm_ai_gateway_mode or "stub").strip().lower()
        if mode == "stub":
            return _stub_patch(
                document,
                message=message,
                focus_node_id=focus_node_id,
                focus_element_id=focus_element_id,
                page_id=page_id,
            )

        gateway = self._gateway()
        system = load_proto_tree_patch_system_prompt()
        context = json.dumps(
            {
                "message": message,
                "focusNodeId": focus_node_id,
                "focusElementId": focus_element_id,
                "pageId": page_id,
                "document": document,
            },
            ensure_ascii=False,
        )
        messages = [
            {"role": "system", "content": system},
            {"role": "user", "content": context},
        ]
        max_tokens = max(int(self._settings.pm_ai_chat_max_tokens or 2048), 1024)
        last_error: Optional[Exception] = None
        for attempt in range(2):
            try:
                reply = gateway.chat(messages, max_tokens=max_tokens)
                text = (
                    reply.get("choices", [{}])[0]
                    .get("message", {})
                    .get("content", "")
                ).strip()
                if text.startswith("```"):
                    text = text.split("\n", 1)[-1].rsplit("```", 1)[0].strip()
                parsed = json.loads(text)
                if not isinstance(parsed, dict):
                    raise ValueError("expected JSON object")
                return _validate_agent_out(parsed)
            except (json.JSONDecodeError, ValueError, KeyError, TypeError) as exc:
                last_error = exc
                if attempt < 1:
                    messages = messages + [
                        {
                            "role": "user",
                            "content": (
                                f"上一输出无效 ({exc!s})，请只输出 "
                                '{"targetNodeId":"","newSubtree":null,'
                                '"elementsDelta":{"upsert":[],"removeIds":[]},'
                                '"change_text":"","assistant_text":""} '
                                "形式的 JSON，不要 markdown。"
                            ),
                        }
                    ]
        assert last_error is not None
        raise last_error
