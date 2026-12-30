"""身份解析：单人开发模式与真实网关身份接入点。

02 §5 约束落地：
- 只有网关认证通过的主体可用，不能信任浏览器自填用户头；
- 可信身份接入不具备时默认禁多人——开发单人模式返回单一合成主体
  （dev-user），该模式下既有全部数据归该主体，旧测试零修改；
- 未认领旧数据不默认归第一个访问者：多人模式不执行认领，存量无主
  对象保持无主，须由迁移或管理员显式认领。

真实网关身份接入点（本期只留接口，不实现）：
A14/网关联调时把 ``trusted_user_id`` 替换为从网关验证上下文读取用户
ID（如 mTLS 客户端证书、签名头解出的主体），约定如下：
1. 只信任服务端验证结果，绝不读取浏览器自填的任何用户头；
2. 验证未通过时抛 HTTPException(401, AUTH_REQUIRED)，而不是回退匿名；
3. 验证通过后业务线授权从 user_biz_line_grants 表读取，空授权即空主体；
4. 切换多人模式前必须先补 T12 双用户矩阵验证（04 验收矩阵）。
"""
from __future__ import annotations

from typing import FrozenSet, Optional

from fastapi import Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db import get_db
from app.models.biz_line import BizLine, BizLineStatus, UserBizLineGrant
from app.models.studio import StudioThreadScope
from app.models.thread import Thread
from app.studio.access.policy import Principal

DEV_USER_ID = "dev-user"
MODE_SINGLE_USER = "single_user"
MODE_AUTHENTICATED = "authenticated"


def trusted_user_id() -> Optional[str]:
    """真实网关身份接入点。单人开发模式下恒返回 None。

    返回 None 表示可信身份未接入（单人模式）；返回用户 ID 表示网关
    已验证该主体，resolve_principal 会切换到多人授权语义。
    """
    return None


def all_active_line_ids(db: Session) -> FrozenSet[str]:
    rows = db.scalars(
        select(BizLine.id).where(BizLine.status == BizLineStatus.active)
    ).all()
    return frozenset(str(row) for row in rows)


def load_grants(db: Session, user_id: str) -> FrozenSet[str]:
    """主体已授权的活跃业务线 ID（字符串集合，与 Principal 约定一致）。"""
    rows = db.scalars(
        select(UserBizLineGrant.biz_line_id)
        .join(BizLine, BizLine.id == UserBizLineGrant.biz_line_id)
        .where(
            UserBizLineGrant.user_id == user_id,
            BizLine.status == BizLineStatus.active,
        )
    ).all()
    return frozenset(str(row) for row in rows)


def single_user_principal(db: Session) -> Principal:
    """开发单人模式的单一合成主体。

    与既有 dev 行为对齐：dev_open_all_biz_lines=True（默认）时授权全部
    活跃业务线；关掉该开关时回落到 dev-user 的 grants 表授权。
    """
    settings = get_settings()
    if settings.dev_open_all_biz_lines:
        lines = all_active_line_ids(db)
    else:
        lines = load_grants(db, DEV_USER_ID)
    return Principal(DEV_USER_ID, lines, MODE_SINGLE_USER)


def resolve_principal(db: Session = Depends(get_db)) -> Principal:
    """解析当前主体。可独立调用（便于服务层复用），不执行任何认领。"""
    user_id = trusted_user_id()
    if user_id is None:
        return single_user_principal(db)
    return Principal(user_id, load_grants(db, user_id), MODE_AUTHENTICATED)


def claim_legacy_objects_for_owner(db: Session, owner_id: str) -> None:
    """单人模式首次接管：为无主旧线程补 thread_scope（幂等，不 commit）。

    只补归属行，不改写 Need.owner_id 等既有字段——存量归属以惰性
    scope 行表达，回退动作即删除这些行。多人模式不调用本函数：
    未认领旧数据不默认归第一个访问者。
    """
    has_scope = (
        select(StudioThreadScope.thread_id)
        .where(StudioThreadScope.thread_id == Thread.id)
        .exists()
    )
    rows = list(db.scalars(select(Thread).where(~has_scope)).all())
    if not rows:
        return
    for thread in rows:
        db.add(StudioThreadScope(thread_id=thread.id, owner_id=owner_id))
    db.flush()


def current_principal(db: Session = Depends(get_db)) -> Principal:
    """旧路由的身份解析依赖。

    单人模式在这里顺带完成旧对象认领（等价于该模式下“既有全部数据
    归该主体”的部署语义）；多人模式不做任何认领。
    """
    principal = resolve_principal(db)
    if principal.mode == MODE_SINGLE_USER:
        claim_legacy_objects_for_owner(db, principal.actor_id)
    return principal
