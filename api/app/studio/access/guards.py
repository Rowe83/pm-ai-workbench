"""旧路由守卫：与 studio 相同的授权策略（02 §5）。

设计约定：
- 无权对象一律 404，不给出存在性提示（复用各路由现有的 *_NOT_FOUND
  文案，响应结构不变）；
- studio 托管对象（存在 studio_need_state）拒绝旧写接口旁路修改：
  有权者得到 409 NEED_MANAGED_BY_STUDIO，硬删得到 409 NEED_IN_USE；
- 无权者永远先拿 404，不会通过 409 暴露对象存在；
- 单人开发模式下，无线主线的存量数据归单一合成主体（02 §5「既有
  全部数据归该主体」），多人模式下维持 policy 的严格判定。
"""
from __future__ import annotations

from typing import Any, Iterable, Optional

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.models.library import ItemScope
from app.models.need import Need
from app.models.studio import StudioNeedState, StudioThreadScope
from app.models.thread import Thread
from app.studio.access.identity import MODE_SINGLE_USER
from app.studio.access.policy import Principal, can_read_need, can_write_need


def need_stage(db: Session, need_id: str) -> str:
    """旧需求的业务阶段：无 studio_need_state 时按 unknown 兼容投影。"""
    state = db.get(StudioNeedState, need_id)
    return state.stage if state is not None else "unknown"


def owns_lineless_estate(principal: Principal, need: Need) -> bool:
    """单人开发模式：无线主线的存量数据归单一合成主体。"""
    return principal.mode == MODE_SINGLE_USER and need.biz_line_id is None


def need_readable(db: Session, principal: Principal, need: Need) -> bool:
    stage = need_stage(db, need.id)
    return can_read_need(principal, need, stage) or (
        owns_lineless_estate(principal, need)
        and (stage != "draft" or need.owner_id == principal.actor_id)
    )


def need_writable(db: Session, principal: Principal, need: Need) -> bool:
    return can_write_need(principal, need) or (
        owns_lineless_estate(principal, need)
        and (need.owner_id == principal.actor_id or not studio_managed(db, need.id))
    )


def studio_managed(db: Session, need_id: str) -> bool:
    """存在 studio_need_state 即视为 studio 托管对象。"""
    return db.get(StudioNeedState, need_id) is not None


def require_need_read(db: Session, principal: Principal, need_id: str) -> Need:
    need = db.get(Need, need_id)
    if need is None or not need_readable(db, principal, need):
        raise HTTPException(status_code=404, detail="NEED_NOT_FOUND")
    return need


def require_need_write(
    db: Session, principal: Principal, need_id: str, *, managed_check: bool = True
) -> Need:
    """旧写接口的对象守卫。managed_check=False 供硬删路径使用——
    是否可删由 need_delete 的引用检查（409 NEED_IN_USE）单独裁决。"""
    need = db.get(Need, need_id)
    if need is None or not need_writable(db, principal, need):
        raise HTTPException(status_code=404, detail="NEED_NOT_FOUND")
    if managed_check and studio_managed(db, need.id):
        raise HTTPException(status_code=409, detail="NEED_MANAGED_BY_STUDIO")
    return need


# ---------- 线程守卫 ----------


def thread_access(db: Session, principal: Principal, thread: Thread) -> str:
    """返回 'own'（本人会话）或 'legacy'（经需求读授权的存量绑定会话）。

    - 有 scope：仅 scope 拥有者可访问，其他人 404 THREAD_NOT_FOUND；
    - 无 scope：仅当其绑定需求对当前主体可读时按存量只读投影放行，
      未认领会话不默认归第一个访问者。
    """
    scope = db.get(StudioThreadScope, thread.id)
    if scope is not None and scope.owner_id != principal.actor_id:
        raise HTTPException(status_code=404, detail="THREAD_NOT_FOUND")
    if thread.need_id:
        need = db.get(Need, thread.need_id)
        if need is None or not need_readable(db, principal, need):
            raise HTTPException(status_code=404, detail="THREAD_NOT_FOUND")
        return "own" if scope is not None else "legacy"
    if scope is not None:
        return "own"
    raise HTTPException(status_code=404, detail="THREAD_NOT_FOUND")


def require_thread_read(
    db: Session, principal: Principal, thread: Thread
) -> str:
    return thread_access(db, principal, thread)


def require_thread_write(
    db: Session, principal: Principal, thread: Thread
) -> str:
    """写守卫：本人会话才可写；绑定到 studio 托管需求时拒绝旧链路写入。"""
    access = thread_access(db, principal, thread)
    if access != "own":
        # thread_access 对无权者已抛 404；走到这里的一定是 legacy 只读会话
        raise HTTPException(status_code=404, detail="THREAD_NOT_FOUND")
    if thread.need_id:
        need = db.get(Need, thread.need_id)
        if need is None or not need_writable(db, principal, need):
            raise HTTPException(status_code=404, detail="NEED_NOT_FOUND")
        if studio_managed(db, need.id):
            raise HTTPException(status_code=409, detail="NEED_MANAGED_BY_STUDIO")
    return access


def thread_listed(db: Session, principal: Principal, thread: Thread) -> bool:
    try:
        thread_access(db, principal, thread)
        return True
    except HTTPException:
        return False


# ---------- 业务线守卫 ----------


def line_granted(principal: Principal, line_id: Optional[Any]) -> bool:
    if line_id is None:
        return False
    return str(line_id) in principal.allowed_biz_line_ids


def require_lines_granted(
    principal: Principal,
    line_ids: Iterable[Optional[Any]],
    *,
    detail: str = "BIZ_NOT_FOUND",
    status_code: int = 400,
) -> None:
    """写操作涉及的业务线必须已授权；未授权线与未知线同形响应，
    不给出“存在但无权”的存在性提示。"""
    for line_id in line_ids:
        if line_id is None:
            continue
        if str(line_id) not in principal.allowed_biz_line_ids:
            raise HTTPException(status_code=status_code, detail=detail)


# ---------- 知识库可见性 ----------


def item_visible(principal: Principal, item: Any) -> bool:
    """知识条目可见性：公共空间对所有人开放，业务线条目按授权线过滤。"""
    scope = getattr(item, "scope", None)
    if scope is not None and (
        scope == ItemScope.public
        or getattr(scope, "value", None) == ItemScope.public.value
    ):
        return True
    return line_granted(principal, getattr(item, "biz_line_id", None))


def library_row_visible(db: Session, principal: Principal, row: dict) -> bool:
    """历史需求投影继承需求的可见性。"""
    need = db.get(Need, row["need_id"])
    return need is not None and need_readable(db, principal, need)
