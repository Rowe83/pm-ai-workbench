from __future__ import annotations

import copy
import json
import uuid
from typing import Any, Dict, Optional, Tuple

from sqlalchemy.orm import Session
from sqlalchemy.orm.attributes import flag_modified

from app.agents.proto_agent import ProtoAgent
from app.agents.proto_bindings import (
    ensure_selectable_bindings,
    resolve_focus_element_id,
    sync_bound_tree_props,
)
from app.agents.proto_fixture import VALID_INTENTS
from app.agents.proto_patch_agent import ProtoPatchAgent
from app.agents.proto_tree_ops import (
    apply_elements_delta,
    apply_tree_remove,
    apply_tree_replace,
    find_node,
    strip_previous_snapshot,
)
from app.agents.proto_tree_patch_agent import (
    ProtoTreePatchAgent,
    repair_add_list_item_if_needed,
)
from app.agents.proto_validate import _sanitize_node
from app.models.need import Need
from app.models.need_message import NeedMessage, NeedMessageRole
from app.models.proto import Proto, ProtoStatus
from app.services.decisions import get_decision_for_need
from app.services.proto_preflight import PreflightResult, run_preflight

_PROP_KEYS = frozenset(
    {
        "text",
        "title",
        "description",
        "tag",
        "color",
        "background",
        "radius",
        "fontsize",
        "height",
        "disabled",
        "borderColor",
        "fontWeight",
        "statusText",
        "statusTone",
        "highlight",
        "checked",
        "label",
        "value",
    }
)

# Live models often emit aliases; normalize into whitelist keys.
_PROP_ALIASES = {
    "border": "borderColor",
    "border_color": "borderColor",
    "bordercolour": "borderColor",
    "borderColour": "borderColor",
    "fontSize": "fontsize",
    "font_size": "fontsize",
    "font_weight": "fontWeight",
    "fontweight": "fontWeight",
    "weight": "fontWeight",
    "status": "tag",
    "badge": "tag",
}


class NeedNotFound(Exception):
    pass


class NoDecision(Exception):
    pass


class ProtoNotFound(Exception):
    pass


class ProtoFinal(Exception):
    pass


class PatchEmpty(Exception):
    pass


class PatchInvalid(Exception):
    pass


class PatchMessageRequired(Exception):
    pass


class InvalidIntent(Exception):
    pass


class ProtoValidate(Exception):
    pass


class ProtoNoTree(Exception):
    pass


class ProtoTreeInvalid(Exception):
    pass


class ProtoUndoEmpty(Exception):
    pass


class ProtoPreflightFailed(Exception):
    def __init__(self, result: PreflightResult) -> None:
        super().__init__("PROTO_PREFLIGHT_FAILED")
        self.result = result


UNDO_CHANGE_TEXT = "撤销上一次改稿"
UNDO_ASSISTANT_TEXT = "已撤销上一次改稿。"


def _normalize_font_weight(value: Any) -> str | None:
    if value is True:
        return "bold"
    if value is False:
        return "normal"
    if isinstance(value, (int, float)):
        if value == 1:
            return "bold"
        if value == 0:
            return "normal"
        return "bold" if value >= 600 else str(int(value))
    if isinstance(value, str):
        text = value.strip().lower()
        if not text:
            return None
        if text in {"bold", "bolder", "semibold", "semi-bold", "heavy"}:
            return "bold"
        if text in {"normal", "regular", "light", "lighter"}:
            return "normal"
        try:
            numeric = float(text)
        except ValueError:
            return value.strip()
        if numeric == 1:
            return "bold"
        if numeric == 0:
            return "normal"
        return "bold" if numeric >= 600 else str(int(numeric))
    return None


def _filter_props(raw: Any) -> Dict[str, Any]:
    if not isinstance(raw, dict):
        return {}
    out: Dict[str, Any] = {}
    for key, value in raw.items():
        raw_key = str(key)
        # Models often return {"bold": true} for 加粗.
        if raw_key in {"bold", "isBold", "is_bold"}:
            weight = _normalize_font_weight(value)
            if weight is not None:
                out["fontWeight"] = weight
            continue
        canon = _PROP_ALIASES.get(raw_key, raw_key)
        if canon not in _PROP_KEYS:
            continue
        if canon == "fontWeight":
            weight = _normalize_font_weight(value)
            if weight is None:
                continue
            out["fontWeight"] = weight
            continue
        out[canon] = value
    return out


def _decided_nonempty(db: Session, need_id: str) -> list[Any]:
    row = get_decision_for_need(db, need_id)
    if row is None:
        return []
    decided = list(row.decided or [])
    out: list[Any] = []
    for item in decided:
        if isinstance(item, dict):
            text = str(item.get("text") or "").strip()
        else:
            text = str(item).strip()
        if text:
            out.append(item)
    return out


def _page_count(document: dict[str, Any]) -> int:
    pages = document.get("pages")
    if isinstance(pages, list):
        return len(pages)
    return 0


def serialize_proto(row: Proto) -> dict[str, Any]:
    return {
        "id": row.id,
        "need_id": row.need_id,
        "status": row.status.value if isinstance(row.status, ProtoStatus) else row.status,
        "version": row.version,
        "document": row.document,
        "created_at": row.created_at,
        "updated_at": row.updated_at,
    }


def get_proto(db: Session, need_id: str) -> Proto:
    need = db.get(Need, need_id)
    if need is None:
        raise NeedNotFound
    row = db.query(Proto).filter(Proto.need_id == need_id).one_or_none()
    if row is None:
        raise ProtoNotFound
    return row


def generate_proto(
    db: Session,
    need_id: str,
    *,
    layout_intent: str | None = None,
    agent: ProtoAgent | None = None,
) -> Tuple[Proto, NeedMessage]:
    need = db.get(Need, need_id)
    if need is None:
        raise NeedNotFound
    decided = _decided_nonempty(db, need_id)
    if not decided:
        raise NoDecision
    existing = db.query(Proto).filter(Proto.need_id == need_id).one_or_none()
    if existing is not None and existing.status == ProtoStatus.final:
        raise ProtoFinal

    intent = (layout_intent or "h5").strip().lower()
    if intent not in VALID_INTENTS:
        raise InvalidIntent

    version = (existing.version + 1) if existing is not None else 1
    proto_agent = agent or ProtoAgent()
    try:
        document = proto_agent.generate(
            need_id=need_id,
            version=version,
            decided=decided,
            layout_intent=intent,
        )
    except (ValueError, json.JSONDecodeError, KeyError, TypeError) as exc:
        raise ProtoValidate from exc

    from app.services.proto_preview_images import attach_page_preview_data_urls

    attach_page_preview_data_urls(document)

    if existing is None:
        row = Proto(
            need_id=need_id,
            status=ProtoStatus.explore,
            version=version,
            document=document,
        )
        db.add(row)
    else:
        existing.status = ProtoStatus.explore
        existing.version = version
        existing.document = document
        row = existing

    need.proto_ready = True
    page_count = _page_count(document)
    message = NeedMessage(
        need_id=need_id,
        role=NeedMessageRole.proto,
        content=f"探索稿 v{version} · {page_count} 屏",
        meta={"command": "gen_proto", "version": version},
    )
    db.add(message)
    db.commit()
    db.refresh(row)
    db.refresh(message)
    return row, message


def patch_proto(db: Session, need_id: str, document: dict[str, Any]) -> Proto:
    need = db.get(Need, need_id)
    if need is None:
        raise NeedNotFound
    row = db.query(Proto).filter(Proto.need_id == need_id).one_or_none()
    if row is None:
        raise ProtoNotFound
    if row.status == ProtoStatus.final:
        raise ProtoFinal
    row.document = document
    db.commit()
    db.refresh(row)
    return row


def nl_patch(
    db: Session,
    need_id: str,
    *,
    message: str,
    focus_element_id: Optional[str] = None,
    page_id: Optional[str] = None,
    agent: Optional[ProtoPatchAgent] = None,
) -> Tuple[Proto, Dict[str, Any], str]:
    text = (message or "").strip()
    if not text:
        raise PatchMessageRequired()
    need = db.get(Need, need_id)
    if need is None:
        raise NeedNotFound()
    row = db.query(Proto).filter(Proto.need_id == need_id).one_or_none()
    if row is None:
        raise ProtoNotFound()
    if row.status == ProtoStatus.final:
        raise ProtoFinal()

    old = copy.deepcopy(row.document or {})
    # D2 trees often ship with empty elements[]; materialize binds before patch.
    working = ensure_selectable_bindings(strip_previous_snapshot(old))
    resolved_focus = resolve_focus_element_id(
        working,
        focus_element_id=focus_element_id,
        page_id=page_id,
    )
    patch_agent = agent or ProtoPatchAgent()
    try:
        agent_out = patch_agent.patch(
            document=working,
            message=text,
            focus_element_id=resolved_focus,
            page_id=page_id,
        )
    except (ValueError, json.JSONDecodeError, KeyError, TypeError) as exc:
        raise PatchInvalid() from exc

    props_patch = agent_out.get("props_patch") or {}
    if not isinstance(props_patch, dict):
        raise PatchInvalid()

    elements = list(working.get("elements") or [])
    by_id = {
        e.get("id"): e
        for e in elements
        if isinstance(e, dict) and e.get("id")
    }
    applied = 0
    touched_name = ""
    for el_id, raw_props in props_patch.items():
        target_id = resolve_focus_element_id(
            working,
            focus_element_id=str(el_id),
            page_id=page_id,
        )
        target = by_id.get(target_id) if target_id else None
        if target is None:
            continue
        filtered = _filter_props(raw_props)
        if not filtered:
            continue
        prev_props = target.get("props") if isinstance(target.get("props"), dict) else {}
        target["props"] = {**prev_props, **filtered}
        if isinstance(filtered.get("text"), str) and filtered["text"].strip():
            target["name"] = str(filtered["text"]).strip()[:24]
        sync_bound_tree_props(working, str(target["id"]), filtered)
        applied += 1
        touched_name = str(target.get("name") or target["id"])
    if applied == 0:
        raise PatchEmpty()

    change = {
        "id": f"ch-ai-{uuid.uuid4().hex[:10]}",
        "text": str(agent_out.get("change_text") or "AI 调整了元素样式"),
        "kind": "视觉",
        "scope": touched_name or "画布",
        "source": "ai",
        "at": "刚刚",
        "by": "AI",
    }
    changes = list(working.get("changes") or [])
    working["changes"] = [change, *changes]
    working["elements"] = elements
    working["previousSnapshot"] = strip_previous_snapshot(old)
    row.document = working
    flag_modified(row, "document")
    db.add(row)
    db.commit()
    db.refresh(row)
    return row, change, str(agent_out.get("assistant_text") or "")


def _resolve_page_for_tree(
    document: dict[str, Any],
    *,
    focus_node_id: Optional[str],
    focus_element_id: Optional[str],
    page_id: Optional[str],
) -> dict[str, Any]:
    pages = [p for p in (document.get("pages") or []) if isinstance(p, dict)]
    if not pages:
        raise ProtoNoTree()

    if page_id:
        for page in pages:
            if page.get("id") == page_id:
                return page
        raise ProtoNoTree()

    if focus_node_id:
        for page in pages:
            tree = page.get("tree")
            if isinstance(tree, dict) and find_node(tree, focus_node_id) is not None:
                return page

    if focus_element_id:
        for el in document.get("elements") or []:
            if isinstance(el, dict) and el.get("id") == focus_element_id:
                el_page = el.get("pageId")
                for page in pages:
                    if page.get("id") == el_page:
                        return page

    return pages[0]


def tree_patch(
    db: Session,
    need_id: str,
    *,
    message: str,
    focus_node_id: Optional[str] = None,
    focus_element_id: Optional[str] = None,
    page_id: Optional[str] = None,
    agent: Optional[ProtoTreePatchAgent] = None,
) -> Tuple[Proto, Dict[str, Any], str]:
    text = (message or "").strip()
    if not text:
        raise PatchMessageRequired()
    need = db.get(Need, need_id)
    if need is None:
        raise NeedNotFound()
    row = db.query(Proto).filter(Proto.need_id == need_id).one_or_none()
    if row is None:
        raise ProtoNotFound()
    if row.status == ProtoStatus.final:
        raise ProtoFinal()

    old = copy.deepcopy(row.document or {})
    working = ensure_selectable_bindings(strip_previous_snapshot(old))

    page = _resolve_page_for_tree(
        working,
        focus_node_id=focus_node_id,
        focus_element_id=focus_element_id,
        page_id=page_id,
    )
    tree = page.get("tree")
    if not isinstance(tree, dict):
        raise ProtoNoTree()

    # Focus may be a materialized element id; prefer resolving to a tree node id.
    resolved_focus_element = resolve_focus_element_id(
        working,
        focus_element_id=focus_element_id,
        page_id=str(page.get("id") or "") or page_id,
    )

    patch_agent = agent or ProtoTreePatchAgent()
    try:
        agent_out = patch_agent.patch(
            document=working,
            message=text,
            focus_node_id=focus_node_id,
            focus_element_id=resolved_focus_element or focus_element_id,
            page_id=str(page.get("id") or "") or page_id,
        )
        agent_out = repair_add_list_item_if_needed(
            working,
            tree,
            page,
            agent_out,
            message=text,
            focus_node_id=focus_node_id,
            focus_element_id=resolved_focus_element or focus_element_id,
        )
    except (ValueError, json.JSONDecodeError, KeyError, TypeError) as exc:
        raise ProtoTreeInvalid() from exc

    target_id = str(agent_out.get("targetNodeId") or "").strip()
    if not target_id or find_node(tree, target_id) is None:
        raise ProtoTreeInvalid()

    page_ids = {
        str(p["id"])
        for p in (working.get("pages") or [])
        if isinstance(p, dict) and p.get("id")
    }
    try:
        apply_elements_delta(
            working,
            agent_out.get("elementsDelta"),
            page_ids=page_ids,
        )
    except ValueError as exc:
        raise ProtoTreeInvalid() from exc

    elements_on_page = {
        str(e["id"])
        for e in (working.get("elements") or [])
        if isinstance(e, dict)
        and e.get("id")
        and e.get("pageId") == page.get("id")
    }

    new_subtree = agent_out.get("newSubtree")
    try:
        if new_subtree is None:
            new_tree = apply_tree_remove(tree, target_id)
        else:
            if not isinstance(new_subtree, dict):
                raise ValueError("newSubtree must be object or null")
            sanitized = _sanitize_node(
                new_subtree,
                page_id=str(page.get("id") or ""),
                element_ids=elements_on_page,
            )
            sanitized["id"] = target_id
            new_tree = apply_tree_replace(tree, target_id, sanitized)
    except ValueError as exc:
        raise ProtoTreeInvalid() from exc

    pages = list(working.get("pages") or [])
    for index, item in enumerate(pages):
        if isinstance(item, dict) and item.get("id") == page.get("id"):
            updated = dict(item)
            updated["tree"] = new_tree
            pages[index] = updated
            break
    working["pages"] = pages
    working = ensure_selectable_bindings(working)

    change = {
        "id": f"ch-ai-{uuid.uuid4().hex[:10]}",
        "text": str(agent_out.get("change_text") or "AI 调整了页面结构"),
        "kind": "结构",
        "scope": target_id,
        "source": "ai",
        "at": "刚刚",
        "by": "AI",
    }
    changes = list(working.get("changes") or [])
    working["changes"] = [change, *changes]
    working["previousSnapshot"] = strip_previous_snapshot(old)
    row.document = working
    flag_modified(row, "document")
    db.add(row)
    db.commit()
    db.refresh(row)
    return row, change, str(agent_out.get("assistant_text") or "")


def undo_proto(
    db: Session, need_id: str
) -> Tuple[Proto, Dict[str, Any], str]:
    need = db.get(Need, need_id)
    if need is None:
        raise NeedNotFound()
    row = db.query(Proto).filter(Proto.need_id == need_id).one_or_none()
    if row is None:
        raise ProtoNotFound()
    if row.status == ProtoStatus.final:
        raise ProtoFinal()

    current = copy.deepcopy(row.document or {})
    snapshot = current.get("previousSnapshot")
    if not isinstance(snapshot, dict) or not snapshot:
        raise ProtoUndoEmpty()

    restored = strip_previous_snapshot(snapshot)
    change = {
        "id": f"ch-undo-{uuid.uuid4().hex[:10]}",
        "text": UNDO_CHANGE_TEXT,
        "kind": "撤销",
        "scope": "画布",
        "source": "ai",
        "at": "刚刚",
        "by": "AI",
    }
    changes = list(restored.get("changes") or [])
    restored["changes"] = [change, *changes]
    restored["previousSnapshot"] = None
    row.document = restored
    flag_modified(row, "document")
    db.add(row)
    db.commit()
    db.refresh(row)
    return row, change, UNDO_ASSISTANT_TEXT


def get_preflight(db: Session, need_id: str) -> PreflightResult:
    if db.get(Need, need_id) is None:
        raise NeedNotFound
    row = db.query(Proto).filter(Proto.need_id == need_id).one_or_none()
    if row is None:
        raise ProtoNotFound
    return run_preflight(dict(row.document or {}))


def finalize_proto(db: Session, need_id: str) -> Tuple[Proto, Optional[NeedMessage]]:
    need = db.get(Need, need_id)
    if need is None:
        raise NeedNotFound
    row = db.query(Proto).filter(Proto.need_id == need_id).one_or_none()
    if row is None:
        raise ProtoNotFound
    if row.status == ProtoStatus.final:
        db.refresh(row)
        return row, None

    result = run_preflight(dict(row.document or {}))
    if not result.ok:
        raise ProtoPreflightFailed(result)

    row.status = ProtoStatus.final
    doc = dict(row.document or {})
    doc["status"] = "final"
    row.document = doc
    need.proto_final = True

    version = row.version
    page_count = _page_count(doc)
    message = NeedMessage(
        need_id=need_id,
        role=NeedMessageRole.proto,
        content=f"已定稿 v{version} · {page_count} 屏",
        meta={"command": "finalize_proto", "version": version},
    )
    db.add(message)
    db.commit()
    db.refresh(row)
    db.refresh(message)
    return row, message