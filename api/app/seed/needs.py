from __future__ import annotations

import json

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.biz_line import BizLine
from app.models.need import Need

# (id, name, biz_code|None, archived, archive_meta|None)
NEED_SEEDS = (
    ("d1", "登录改版", "main_app", False, None),
    ("d2", "支付流程 · 退款防重", None, False, None),
    (
        "d3",
        "会员权益页",
        "value_added",
        True,
        {
            "version": "交付包 v2",
            "at": "2026-09-18",
            "doc": "6 章 · 21 条",
            "pages": 4,
            "decided": [{"text": "对比表只比 4 项差异权益"}],
        },
    ),
    (
        "d0",
        "登录改版 v1（2025）",
        "main_app",
        True,
        {
            "version": "交付包 v1.2",
            "at": "2025-09-18",
            "doc": "5 章 · 18 条",
            "pages": 3,
            "decided": [{"text": "账密登录保留为备选入口"}],
        },
    ),
)

EXPECTED_ARCHIVED_NEED_COUNT = sum(1 for row in NEED_SEEDS if row[3])


def seed_needs(db: Session) -> int:
    code_to_id = {row.code: row.id for row in db.scalars(select(BizLine)).all()}
    created = 0
    for need_id, name, biz_code, archived, archive_meta in NEED_SEEDS:
        existing = db.get(Need, need_id)
        biz_line_id = code_to_id.get(biz_code) if biz_code else None
        meta_text = json.dumps(archive_meta, ensure_ascii=False) if archive_meta else None
        if existing:
            existing.name = name
            existing.biz_line_id = biz_line_id
            existing.archived = archived
            existing.archive_meta = meta_text
            continue
        db.add(
            Need(
                id=need_id,
                name=name,
                biz_line_id=biz_line_id,
                archived=archived,
                archive_meta=meta_text,
            )
        )
        created += 1
    db.commit()
    return created
