from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.biz_line import BizLine
from app.models.need import Need

NEED_SEEDS = (
    ("d1", "登录改版", "main_app", False),
    ("d2", "支付流程 · 退款防重", None, False),  # no biz → NO_BIZ_LINE
    ("d3", "会员权益页", "value_added", True),
)


def seed_needs(db: Session) -> int:
    code_to_id = {row.code: row.id for row in db.scalars(select(BizLine)).all()}
    created = 0
    for need_id, name, biz_code, archived in NEED_SEEDS:
        existing = db.get(Need, need_id)
        biz_line_id = code_to_id.get(biz_code) if biz_code else None
        if existing:
            existing.name = name
            existing.biz_line_id = biz_line_id
            existing.archived = archived
            continue
        db.add(
            Need(
                id=need_id,
                name=name,
                biz_line_id=biz_line_id,
                archived=archived,
            )
        )
        created += 1
    db.commit()
    return created
