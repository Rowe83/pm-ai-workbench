from __future__ import annotations

import json
from typing import Any, Dict, Optional, Tuple

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.biz_line import BizLine
from app.models.need import Need

# id, name, biz_code, archived, archive_meta, flags
# flags: has_decision, proto_ready, proto_final, doc_ready, pkg_ready, ui_link, owner_id
NeedSeed = Tuple[
    str,
    str,
    Optional[str],
    bool,
    Optional[Dict[str, Any]],
    Dict[str, Any],
]

NEED_SEEDS: Tuple[NeedSeed, ...] = (
    (
        "d1",
        "登录改版",
        "main_app",
        False,
        None,
        {
            "has_decision": True,
            "proto_ready": True,
            "proto_final": False,
            "doc_ready": False,
            "pkg_ready": False,
            "ui_link": "https://lanhuapp.com/link/#/invite?sid=lx0b8lXU",
            "owner_id": "dev-user",
        },
    ),
    (
        "d2",
        "支付流程 · 退款防重",
        None,
        False,
        None,
        {
            "has_decision": False,
            "proto_ready": False,
            "proto_final": False,
            "doc_ready": False,
            "pkg_ready": False,
            "ui_link": None,
            "owner_id": "dev-user",
        },
    ),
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
        {
            "has_decision": True,
            "proto_ready": True,
            "proto_final": True,
            "doc_ready": True,
            "pkg_ready": True,
            "ui_link": None,
            "owner_id": "dev-user",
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
        {
            "has_decision": True,
            "proto_ready": True,
            "proto_final": True,
            "doc_ready": True,
            "pkg_ready": True,
            "ui_link": None,
            "owner_id": "dev-user",
        },
    ),
)

EXPECTED_ARCHIVED_NEED_COUNT = sum(1 for row in NEED_SEEDS if row[3])
EXPECTED_NEED_COUNT = len(NEED_SEEDS)


def seed_needs(db: Session) -> int:
    code_to_id = {row.code: row.id for row in db.scalars(select(BizLine)).all()}
    created = 0
    for need_id, name, biz_code, archived, archive_meta, flags in NEED_SEEDS:
        existing = db.get(Need, need_id)
        biz_line_id = code_to_id.get(biz_code) if biz_code else None
        meta_text = json.dumps(archive_meta, ensure_ascii=False) if archive_meta else None
        values = {
            "name": name,
            "biz_line_id": biz_line_id,
            "archived": archived,
            "archive_meta": meta_text,
            "owner_id": flags.get("owner_id") or "dev-user",
            "has_decision": bool(flags.get("has_decision")),
            "proto_ready": bool(flags.get("proto_ready")),
            "proto_final": bool(flags.get("proto_final")),
            "doc_ready": bool(flags.get("doc_ready")),
            "pkg_ready": bool(flags.get("pkg_ready")),
            "tracking_ready": bool(flags.get("tracking_ready")),
            "ui_link": flags.get("ui_link"),
        }
        if existing:
            for key, value in values.items():
                setattr(existing, key, value)
            continue
        db.add(Need(id=need_id, **values))
        created += 1
    db.commit()
    return created
