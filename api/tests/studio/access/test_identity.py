"""身份解析依赖测试：单人开发模式、业务线授权加载、旧对象认领。

02 §5：可信身份接入不具备时默认禁多人——开发单人模式使用单一合成主体
（dev-user），该模式下既有全部数据归该主体；未认领旧数据不默认归第一个
访问者（多人模式下不认领）。
"""
from __future__ import annotations

import uuid

import pytest
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session

import app.models  # noqa: F401  register all ORM models
from app.db import Base
from app.models.biz_line import BizLine, UserBizLineGrant
from app.models.studio import StudioThreadScope
from app.models.thread import Thread


def identity_module():
    from app.studio.access import identity

    return identity


@pytest.fixture()
def engine():
    eng = create_engine("sqlite://")
    Base.metadata.create_all(eng)
    return eng


def seed_lines(db: Session) -> list:
    lines = [
        BizLine(code="main_app", name="华彩人生APP", sort_order=10),
        BizLine(code="value_added", name="增值产品", sort_order=20),
    ]
    db.add_all(lines)
    db.flush()
    return lines


def test_single_user_mode_uses_synthetic_principal_with_all_active_lines(engine) -> None:
    m = identity_module()
    with Session(engine) as db:
        lines = seed_lines(db)
        principal = m.resolve_principal(db)
        assert principal.actor_id == m.DEV_USER_ID
        assert principal.mode == m.MODE_SINGLE_USER
        assert principal.allowed_biz_line_ids == {str(line.id) for line in lines}


def test_single_user_mode_respects_dev_grant_switch(engine, monkeypatch) -> None:
    """dev_open_all_biz_lines=False 时回落到 grants 表（与既有 biz_lines 行为一致）。"""
    m = identity_module()
    monkeypatch.setenv("DEV_OPEN_ALL_BIZ_LINES", "false")
    from app.config import get_settings

    get_settings.cache_clear()
    with Session(engine) as db:
        lines = seed_lines(db)
        db.add(UserBizLineGrant(user_id=m.DEV_USER_ID, biz_line_id=lines[0].id))
        db.flush()
        principal = m.resolve_principal(db)
        assert principal.allowed_biz_line_ids == {str(lines[0].id)}
    get_settings.cache_clear()


def test_gateway_principal_loads_grants_and_does_not_claim_legacy_data(engine) -> None:
    """真实网关身份接入点：授权从 grants 表读取，旧对象不自动认领。"""
    m = identity_module()
    with Session(engine) as db:
        lines = seed_lines(db)
        db.add(UserBizLineGrant(user_id="alice", biz_line_id=lines[0].id))
        legacy = Thread(title="存量会话")
        db.add(legacy)
        db.flush()

        def fake_gateway_user():
            return "alice"

        monkey_user = fake_gateway_user
        original = m.trusted_user_id
        try:
            m.trusted_user_id = fake_gateway_user
            principal = m.resolve_principal(db)
            assert principal.actor_id == "alice"
            assert principal.mode == m.MODE_AUTHENTICATED
            assert principal.allowed_biz_line_ids == {str(lines[0].id)}
            # 多人模式：旧线程保持无主，不默认归第一个访问者
            assert db.get(StudioThreadScope, legacy.id) is None
        finally:
            m.trusted_user_id = original


def test_single_user_claim_assigns_scopeless_threads_once(engine) -> None:
    m = identity_module()
    with Session(engine) as db:
        seed_lines(db)
        first = Thread(title="存量会话1")
        second = Thread(title="存量会话2", need_id=None)
        owned = Thread(title="已有归属")
        db.add_all([first, second, owned])
        db.flush()
        db.add(StudioThreadScope(thread_id=owned.id, owner_id="someone"))
        db.flush()

        m.claim_legacy_objects_for_owner(db, m.DEV_USER_ID)
        db.flush()
        assert db.get(StudioThreadScope, first.id).owner_id == m.DEV_USER_ID
        assert db.get(StudioThreadScope, second.id).owner_id == m.DEV_USER_ID
        # 已有归属的记录不被覆盖
        assert db.get(StudioThreadScope, owned.id).owner_id == "someone"
        # 幂等：重复认领不产生重复行
        m.claim_legacy_objects_for_owner(db, m.DEV_USER_ID)
        rows = list(
            db.scalars(
                select(StudioThreadScope).where(
                    StudioThreadScope.thread_id == first.id
                )
            )
        )
        assert len(rows) == 1


def test_claim_never_touches_need_owner_data(engine) -> None:
    """认领只补 thread_scope，不改写 Need.owner_id 等既有字段。"""
    from app.models.need import Need

    m = identity_module()
    with Session(engine) as db:
        lines = seed_lines(db)
        db.add(Need(id="n_x", name="他人需求", biz_line_id=lines[1].id, owner_id="someone"))
        db.flush()
        m.claim_legacy_objects_for_owner(db, m.DEV_USER_ID)
        assert db.get(Need, "n_x").owner_id == "someone"
