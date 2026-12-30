from __future__ import annotations

from typing import Tuple

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.inbox import InboxItem

# id, title, source, tag, rice — matches web/src/lib/mock/db.ts inbox seeds
InboxSeed = Tuple[str, str, str, str, str]

INBOX_SEEDS: Tuple[InboxSeed, ...] = (
    ("in1", "登录验证码收不到", "产品-需求群 · 张研发", "体验", "R 8 · I 6 · C 5 · E 3"),
    ("in2", "退款按钮可重复提交", "客服工单 #8821", "缺陷", "R 9 · I 8 · C 4 · E 2"),
    ("in3", "会员权益页希望加对比", "用户访谈 2026-09", "增长", "R 5 · I 4 · C 6 · E 5"),
    ("in4", "导出报表支持 CSV", "销售侧反馈", "内部", "R 4 · I 3 · C 8 · E 2"),
)


def seed_inbox_items(db: Session) -> int:
    existing = db.scalar(select(InboxItem.id).limit(1))
    if existing is not None:
        return 0
    for item_id, title, source, tag, rice in INBOX_SEEDS:
        db.add(
            InboxItem(
                id=item_id,
                title=title,
                source=source,
                tag=tag,
                rice=rice,
            )
        )
    db.commit()
    return len(INBOX_SEEDS)
