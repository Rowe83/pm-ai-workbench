"""BizLine seeds aligned with knowledge-library design §3.1."""

from __future__ import annotations

from typing import Sequence

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.biz_line import BizLine, BizLineKind, BizLineStatus, UserBizLineGrant

# (code, name, description, sort_order)
BIZ_LINE_SEEDS: Sequence[tuple[str, str, str, int]] = (
    ("intensive", "集约化", "集中运营、柜面整合与分支作业标准", 10),
    ("value_added", "增值产品", "会员权益、行情与工具类付费产品", 20),
    ("service_system", "服务体系", "适当性、客服与投诉处理标准", 30),
    ("marketing", "营销获客", "开户活动、渠道投放与拉新转化", 40),
    ("financial_product", "金融产品", "理财、收益凭证与产品货架", 50),
    ("fund_advisory", "基金投顾", "组合策略、调仓披露与持有体验", 60),
    ("advisory_team", "投顾管理", "投顾展业、考核与服务半径", 70),
    ("main_app", "华彩人生APP", "主 App 功能、交易与首页体验", 80),
    ("employee", "员工端", "员工工作台与展业工具", 90),
    ("platform", "平台", "账户权限、消息、埋点与外部接口", 100),
)

EXPECTED_BIZ_LINE_COUNT = len(BIZ_LINE_SEEDS)

DEV_USER_ID = "dev-user"


def seed_biz_lines(db: Session, *, grant_all_to_dev: bool = True) -> int:
    """Idempotent seed of active biz lines. Returns number of rows created."""
    created = 0
    for code, name, description, sort_order in BIZ_LINE_SEEDS:
        existing = db.scalar(select(BizLine).where(BizLine.code == code))
        if existing:
            existing.name = name
            existing.description = description
            existing.sort_order = sort_order
            existing.status = BizLineStatus.active
            existing.kind = BizLineKind.business
            continue
        db.add(
            BizLine(
                code=code,
                name=name,
                description=description,
                status=BizLineStatus.active,
                kind=BizLineKind.business,
                sort_order=sort_order,
            )
        )
        created += 1
    db.flush()

    if grant_all_to_dev:
        lines = db.scalars(select(BizLine)).all()
        for line in lines:
            granted = db.scalar(
                select(UserBizLineGrant).where(
                    UserBizLineGrant.user_id == DEV_USER_ID,
                    UserBizLineGrant.biz_line_id == line.id,
                )
            )
            if granted:
                continue
            db.add(UserBizLineGrant(user_id=DEV_USER_ID, biz_line_id=line.id))

    db.commit()
    return created
