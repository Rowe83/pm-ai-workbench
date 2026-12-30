"""E17 能力探测服务。

契约依据 01 §一 E17：GET /capabilities →
{studio,discussion,prototype,document,review,reasonCodes[],bizLines:[{code,name}]}，
取服务端开关与权限交集。

HTTP 入口位于 app.api.v1.studio_capabilities，由 A14 注册主路由。

灰度开关建议（04 §四）由 A14 在 Settings 中补齐：
STUDIO_ENABLED / STUDIO_WRITES_ENABLED / STUDIO_OD_ENABLED /
STUDIO_DOCS_ENABLED / STUDIO_REVIEW_ENABLED，默认关闭。
开关未配置或读取失败时一律按关闭处理（fail-closed）。
"""
from __future__ import annotations

from typing import Any, Iterable

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.biz_line import BizLine, BizLineStatus
from app.schemas.studio import BizLine as BizLineOut, Capabilities
from app.studio.access.policy import Principal

REASON_STUDIO_DISABLED = "STUDIO_DISABLED"
REASON_WRITES_DISABLED = "WRITES_DISABLED"
REASON_NO_BIZ_LINE = "NO_BIZ_LINE"
REASON_OD_DISABLED = "OD_DISABLED"
REASON_DOCS_DISABLED = "DOCS_DISABLED"
REASON_REVIEW_DISABLED = "REVIEW_DISABLED"


def _switch(settings: Any, name: str, default: bool = False) -> bool:
    """读取服务端开关；读取失败按关闭处理（04 §四 fail-closed）。"""
    try:
        return bool(getattr(settings, name, default))
    except Exception:
        return False


def _od_enabled(settings: Any) -> bool:
    """原型开关优先读取 studio 配置，缺省沿用旧 OD 开关。"""
    return _switch(
        settings, "studio_od_enabled", default=_switch(settings, "pm_open_design_enabled")
    )


def _sort_key(line: Any):
    try:
        order = line.sort_order
    except Exception:
        order = 0
    return (order, line.code)


def compute_capabilities(
    principal: Principal,
    *,
    settings: Any,
    biz_lines: Iterable[Any],
) -> Capabilities:
    """计算主体可用的能力集合。

    - studio：总开关，只描述新创作入口是否开放；
    - discussion：允许无业务线的纯讨论，但要求写入开关开启；
    - prototype/document/review：需要写入开关 + 至少一条已授权业务线
      + 对应动作开关（原型/文档/评审）；
    - bizLines：服务端业务线与主体授权的交集，按 sort_order 输出；
    - reasonCodes：按固定顺序给出全部适用原因，供前端给出可恢复说明。

    本函数不落库、不读 Request；调用方传入 Settings 与业务线行。
    """
    reasons: list[str] = []
    studio = _switch(settings, "studio_enabled")
    granted = [ln for ln in biz_lines if str(ln.id) in principal.allowed_biz_line_ids]
    granted.sort(key=_sort_key)
    has_line = bool(granted)

    if not studio:
        # 总开关关闭：单个能力不给独立原因，避免把内部开关状态拆散给客户端
        reasons.append(REASON_STUDIO_DISABLED)
        discussion = prototype = document = review = False
    else:
        writes = _switch(settings, "studio_writes_enabled")
        discussion = writes
        if not writes:
            reasons.append(REASON_WRITES_DISABLED)
        if not has_line:
            reasons.append(REASON_NO_BIZ_LINE)
        od_on = _od_enabled(settings)
        docs_on = _switch(settings, "studio_docs_enabled")
        review_on = _switch(settings, "studio_review_enabled")
        prototype = writes and has_line and od_on
        document = writes and has_line and docs_on
        review = writes and has_line and review_on
        # 动作开关原因只在写入与业务线都就绪时才归因到对应开关
        if writes and has_line:
            if not od_on:
                reasons.append(REASON_OD_DISABLED)
            if not docs_on:
                reasons.append(REASON_DOCS_DISABLED)
            if not review_on:
                reasons.append(REASON_REVIEW_DISABLED)

    return Capabilities(
        studio=studio,
        discussion=discussion,
        prototype=prototype,
        document=document,
        review=review,
        reason_codes=reasons,
        biz_lines=[BizLineOut(code=ln.code, name=ln.name) for ln in granted],
    )


def load_capabilities(
    db: Session,
    principal: Principal,
    *,
    settings: Any = None,
) -> Capabilities:
    """装配便捷函数：A14 挂路由时可直接调用（读取活跃业务线并求交集）。"""
    if settings is None:
        from app.config import get_settings

        settings = get_settings()
    lines = list(
        db.scalars(
            select(BizLine).where(BizLine.status == BizLineStatus.active)
        ).all()
    )
    return compute_capabilities(principal, settings=settings, biz_lines=lines)
