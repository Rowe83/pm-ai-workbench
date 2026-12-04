"""Sync and list Need ↔ BizLine associations."""

from __future__ import annotations

import uuid
from typing import Iterable, List, Optional, Sequence

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.models.biz_line import BizLine
from app.models.need import Need
from app.models.need_biz_line import NeedBizLine


def list_biz_line_ids_for_need(db: Session, need_id: str) -> List[uuid.UUID]:
    rows = list(
        db.scalars(
            select(NeedBizLine.biz_line_id).where(NeedBizLine.need_id == need_id)
        ).all()
    )
    if rows:
        return list(rows)
    need = db.get(Need, need_id)
    if need and need.biz_line_id:
        return [need.biz_line_id]
    return []


def sync_need_biz_lines(
    db: Session,
    need: Need,
    biz_line_ids: Sequence[uuid.UUID],
    *,
    primary_id: Optional[uuid.UUID] = None,
) -> None:
    unique: List[uuid.UUID] = []
    seen = set()
    for line_id in biz_line_ids:
        if line_id in seen:
            continue
        seen.add(line_id)
        unique.append(line_id)

    if not unique:
        raise ValueError("BIZ_LINE_REQUIRED")

    primary = primary_id or need.biz_line_id or unique[0]
    if primary not in unique:
        raise ValueError("INVALID_PRIMARY_BIZ_LINE")

    for line_id in unique:
        if db.get(BizLine, line_id) is None:
            raise ValueError("BIZ_LINE_NOT_FOUND")

    db.execute(delete(NeedBizLine).where(NeedBizLine.need_id == need.id))
    for line_id in unique:
        db.add(
            NeedBizLine(
                need_id=need.id,
                biz_line_id=line_id,
                is_primary=(line_id == primary),
            )
        )
    need.biz_line_id = primary
    db.flush()


def resolve_codes_to_ids(db: Session, codes: Iterable[str]) -> List[uuid.UUID]:
    ids: List[uuid.UUID] = []
    for code in codes:
        value = (code or "").strip()
        if not value:
            continue
        line = db.scalar(select(BizLine).where(BizLine.code == value))
        if line is None:
            raise KeyError(value)
        if line.id not in ids:
            ids.append(line.id)
    return ids
