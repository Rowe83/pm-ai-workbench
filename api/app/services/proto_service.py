from __future__ import annotations

import copy
import json
import uuid
from typing import Any, Dict, Optional, Tuple

from sqlalchemy.orm import Session
from sqlalchemy.orm.attributes import flag_modified

from app.agents.proto_agent import ProtoAgent
from app.agents.proto_fixture import VALID_INTENTS
from app.agents.proto_patch_agent import ProtoPatchAgent
from app.models.need import Need
from app.models.need_message import NeedMessage, NeedMessageRole
from app.models.proto import Proto, ProtoStatus
from app.services.decisions import get_decision_for_need

_PROP_KEYS = frozenset(
    {
        "text",
        "color",
        "background",
        "radius",
        "fontsize",
        "height",
        "disabled",
        "borderColor",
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


def _filter_props(raw: Any) -> Dict[str, Any]:
    if not isinstance(raw, dict):
        return {}
    out: Dict[str, Any] = {}
    for key, value in raw.items():
        canon = _PROP_ALIASES.get(str(key), str(key))
        if canon not in _PROP_KEYS:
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

    document = copy.deepcopy(row.document or {})
    patch_agent = agent or ProtoPatchAgent()
    try:
        agent_out = patch_agent.patch(
            document=document,
            message=text,
            focus_element_id=focus_element_id,
            page_id=page_id,
        )
    except (ValueError, json.JSONDecodeError, KeyError, TypeError) as exc:
        raise PatchInvalid() from exc

    props_patch = agent_out.get("props_patch") or {}
    if not isinstance(props_patch, dict):
        raise PatchInvalid()

    elements = list(document.get("elements") or [])
    by_id = {
        e.get("id"): e
        for e in elements
        if isinstance(e, dict) and e.get("id")
    }
    applied = 0
    touched_name = ""
    for el_id, raw_props in props_patch.items():
        target = by_id.get(el_id)
        if target is None:
            continue
        filtered = _filter_props(raw_props)
        if not filtered:
            continue
        old = target.get("props") if isinstance(target.get("props"), dict) else {}
        target["props"] = {**old, **filtered}
        applied += 1
        touched_name = str(target.get("name") or el_id)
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
    changes = list(document.get("changes") or [])
    document["changes"] = [change, *changes]
    document["elements"] = elements
    row.document = document
    flag_modified(row, "document")
    db.add(row)
    db.commit()
    db.refresh(row)
    return row, change, str(agent_out.get("assistant_text") or "")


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