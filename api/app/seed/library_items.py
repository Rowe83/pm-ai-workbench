"""Demo LibraryItem seeds for Wave K.2 (multi-biz, L3, stale, public/design)."""

from __future__ import annotations

from typing import Sequence

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.biz_line import BizLine
from app.models.library import (
    ItemScope,
    ItemStatus,
    ItemType,
    LibraryItem,
    PublicSpace,
    SensitivityLevel,
    SourceKind,
)

# (seed_key, biz_code|None, scope, public_space|None, type, title, source, level, snippet, stale, stale_note)
LIBRARY_ITEM_SEEDS: Sequence[tuple] = (
    (
        "l1",
        "main_app",
        ItemScope.biz,
        None,
        ItemType.clause,
        "支付流程 PRD v4",
        SourceKind.feishu,
        SensitivityLevel.L2,
        "退款需二次确认；同一订单 24 小时内重复退款请求应被拦截",
        True,
        "源已更新，依赖它的 2 条结论可能失效",
    ),
    (
        "l2",
        "main_app",
        ItemScope.biz,
        None,
        ItemType.metric,
        "登录页转化漏斗 · 近 30 天",
        SourceKind.feishu,
        SensitivityLevel.L2,
        "首屏手机号填写完成率 62%，重复获取率 18%",
        False,
        None,
    ),
    (
        "l3",
        "main_app",
        ItemScope.biz,
        None,
        ItemType.user,
        "用户访谈记录 2026-09（8 人）",
        SourceKind.upload,
        SensitivityLevel.L3,
        "5/8 提到「不知道验证码发没发出去」",
        False,
        None,
    ),
    (
        "l4",
        "platform",
        ItemScope.biz,
        None,
        ItemType.clause,
        "短信服务商接口文档",
        SourceKind.web,
        SensitivityLevel.L1,
        "单号码频控 10 次/日，超限返回 429 + retry_after",
        False,
        None,
    ),
    (
        "l8",
        "value_added",
        ItemScope.biz,
        None,
        ItemType.clause,
        "会员权益体系 PRD v2",
        SourceKind.feishu,
        SensitivityLevel.L2,
        "权益差异只列 4 项，其余档位统一「各档均含」",
        False,
        None,
    ),
    (
        "l11",
        "service_system",
        ItemScope.biz,
        None,
        ItemType.clause,
        "适当性管理双录流程规范",
        SourceKind.feishu,
        SensitivityLevel.L3,
        "风险等级不匹配时必须双录留痕并二次确认",
        False,
        None,
    ),
    (
        "l12",
        "service_system",
        ItemScope.biz,
        None,
        ItemType.metric,
        "客服工单一次解决率口径",
        SourceKind.feishu,
        SensitivityLevel.L2,
        "24 小时内无二次来电才算一次解决",
        True,
        "口径随工单系统升级调整，旧结论需复核",
    ),
    (
        "ds1",
        None,
        ItemScope.public,
        PublicSpace.design,
        ItemType.clause,
        "华彩会员 v3 · 设计系统说明",
        SourceKind.system,
        SensitivityLevel.L1,
        "色板 / 字号 / Token / 组件规范；原型主色只从这里取",
        False,
        None,
    ),
)

EXPECTED_LIBRARY_ITEM_COUNT = len(LIBRARY_ITEM_SEEDS)


def seed_library_items(db: Session) -> int:
    """Idempotent seed keyed by title. Returns number of rows created."""
    code_to_id = {
        row.code: row.id for row in db.scalars(select(BizLine)).all()
    }
    created = 0
    for (
        _key,
        biz_code,
        scope,
        public_space,
        item_type,
        title,
        source_kind,
        level,
        snippet,
        stale,
        stale_note,
    ) in LIBRARY_ITEM_SEEDS:
        existing = db.scalar(select(LibraryItem).where(LibraryItem.title == title))
        biz_line_id = code_to_id.get(biz_code) if biz_code else None
        if existing:
            existing.biz_line_id = biz_line_id
            existing.scope = scope
            existing.public_space = public_space
            existing.type = item_type
            existing.source_kind = source_kind
            existing.level = level
            existing.snippet = snippet
            existing.stale = stale
            existing.stale_note = stale_note
            existing.status = ItemStatus.published
            continue
        db.add(
            LibraryItem(
                biz_line_id=biz_line_id,
                scope=scope,
                public_space=public_space,
                type=item_type,
                title=title,
                source_kind=source_kind,
                level=level,
                status=ItemStatus.published,
                snippet=snippet,
                body_text=snippet,
                stale=stale,
                stale_note=stale_note,
                ref_count=0,
                created_by="seed",
            )
        )
        created += 1
    db.commit()
    return created
