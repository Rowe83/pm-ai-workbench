from __future__ import annotations

import uuid
from typing import Any, Dict, Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.biz_line import BizLine
from app.models.need import Need
from app.models.thread import Thread
from app.services.need_biz_lines import list_biz_line_ids_for_need
from app.services.need_stage import compute_stage, next_action, stage_label


def serialize_need(db: Session, need: Need) -> Dict[str, Any]:
    biz_code = None
    biz_name = None
    if need.biz_line_id:
        line = db.get(BizLine, need.biz_line_id)
        if line:
            biz_code = line.code
            biz_name = line.name
    stage = compute_stage(need)
    thread = db.scalar(
        select(Thread)
        .where(Thread.need_id == need.id)
        .order_by(Thread.updated_at.desc())
        .limit(1)
    )
    return {
        "id": need.id,
        "name": need.name,
        "biz_line_id": need.biz_line_id,
        "biz_line_ids": list_biz_line_ids_for_need(db, need.id),
        "biz_code": biz_code,
        "biz_name": biz_name,
        "owner_id": need.owner_id,
        "has_decision": need.has_decision,
        "proto_ready": need.proto_ready,
        "proto_final": need.proto_final,
        "doc_ready": need.doc_ready,
        "pkg_ready": need.pkg_ready,
        "tracking_ready": need.tracking_ready,
        "ui_link": need.ui_link,
        "archived": need.archived,
        "stage": stage,
        "stage_label": stage_label(stage),
        "next_action": next_action(need),
        "source_thread_id": str(thread.id) if thread else None,
        "source_thread_title": thread.title if thread else None,
        "created_at": need.created_at,
        "updated_at": need.updated_at,
    }


def resolve_biz_line_id(db: Session, biz_code: Optional[str]) -> Optional[uuid.UUID]:
    if not biz_code:
        return None
    line = db.scalar(select(BizLine).where(BizLine.code == biz_code))
    if line is None:
        raise KeyError(biz_code)
    return line.id
