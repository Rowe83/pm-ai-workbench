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
    find_first_bound_leaf,
    find_first_section,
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


def _wants_add_list_item(message: str) -> bool:
    text = (message or "").strip()
    if not text:
        return False
    return bool(_ADD_LIST_ITEM_RE.search(text))


def _extract_list_item_label(message: str) -> str:
    text = (message or "").strip()
    quoted = re.search(r"[「“\"']([^」”\"']+)[」”\"']", text)
    if quoted:
        label = quoted.group(1).strip()
        if label:
            return label
    named = re.search(
        r"(?:新增|添加|插入|加一?[个项行]?)\s*(?:列表项|列表|一项|一行|条目)?\s*[：:\s]*([^\s，。；;]+)\s*$",
        text,
    )
    if named:
        label = named.group(1).strip()
        if label and label not in {"列表项", "列表", "一项", "一行", "条目"}:
            return label
    return "新列表项"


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
    children = list(new_subtree.get("children") or [])
    children.append(new_item)
    new_subtree["children"] = children
    new_subtree["id"] = list_id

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
        "assistant_text": f"已在列表末尾新增「{label}」，原有列表项均保留。",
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

    if _wants_add_list_item(message):
        return _stub_add_list_item(
            document,
            tree,
            page,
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
