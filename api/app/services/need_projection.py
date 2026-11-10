from __future__ import annotations

import json
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.biz_line import BizLine
from app.models.need import Need


def _parse_meta(raw: Optional[str]) -> Dict[str, Any]:
    if not raw:
        return {}
    try:
        data = json.loads(raw)
        return data if isinstance(data, dict) else {}
    except json.JSONDecodeError:
        return {}


def project_need(db: Session, need: Need) -> Dict[str, Any]:
    meta = _parse_meta(need.archive_meta)
    biz_code = None
    biz_name = None
    if need.biz_line_id:
        line = db.get(BizLine, need.biz_line_id)
        if line:
            biz_code = line.code
            biz_name = line.name

    decided = meta.get("decided") or []
    decided_n = len(decided) if isinstance(decided, list) else 0
    pages = meta.get("pages") or 0
    version = meta.get("version") or "已交付"
    doc = meta.get("doc") or ""
    at = meta.get("at") or ""
    snippet = f"{version} · {pages} 屏原型 · {decided_n} 条结论 · {doc}".strip(" ·")

    now = datetime.now(timezone.utc)
    return {
        "id": f"need:{need.id}",
        "kind": "need",
        "need_id": need.id,
        "biz_line_id": need.biz_line_id,
        "biz_code": biz_code,
        "biz_name": biz_name,
        "scope": "public",
        "public_space": "need",
        "type": "decision",
        "title": need.name,
        "source_kind": "system",
        "source_uri": f"/make/{need.id}",
        "level": "L2",
        "status": "published",
        "snippet": snippet,
        "stale": False,
        "stale_note": None,
        "ref_count": 0,
        "created_at": need.created_at or now,
        "updated_at": need.updated_at or now,
        "body_text": None,
        "archived_at": at or None,
    }


def list_archived_need_projections(
    db: Session,
    *,
    kb: str = "all",
    item_type: Optional[str] = None,
    q: Optional[str] = None,
) -> List[Dict[str, Any]]:
    if item_type and item_type != "decision":
        return []

    if kb == "design":
        return []

    stmt = select(Need).where(Need.archived.is_(True))
    if kb not in {"all", "need"}:
        line = db.scalar(select(BizLine).where(BizLine.code == kb))
        if line is None:
            return []
        stmt = stmt.where(Need.biz_line_id == line.id)

    needs = list(db.scalars(stmt.order_by(Need.updated_at.desc())).all())
    projected = [project_need(db, need) for need in needs]

    query = (q or "").strip()
    if query:
        projected = [
            row
            for row in projected
            if query in row["title"] or query in (row["snippet"] or "")
        ]
    return projected


def count_archived_needs(db: Session, *, biz_line_id: Optional[uuid.UUID] = None) -> int:
    stmt = select(Need).where(Need.archived.is_(True))
    if biz_line_id is not None:
        stmt = stmt.where(Need.biz_line_id == biz_line_id)
    return len(list(db.scalars(stmt).all()))
