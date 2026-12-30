"""E17 能力探测服务与 HTTP 契约测试。

契约依据 01 §一 E17：GET /capabilities →
{studio,discussion,prototype,document,review,reasonCodes[],bizLines:[{code,name}]}，
取服务端开关与权限交集。
"""
from __future__ import annotations

from types import SimpleNamespace
from uuid import UUID

from app.studio.access.policy import Principal


def capabilities_module():
    from app.studio.access import capabilities

    return capabilities


def all_on_settings() -> SimpleNamespace:
    return SimpleNamespace(
        studio_enabled=True,
        studio_writes_enabled=True,
        studio_od_enabled=True,
        studio_docs_enabled=True,
        studio_review_enabled=True,
    )


def biz_line(code: str, name: str, sort_order: int, line_id: str) -> SimpleNamespace:
    return SimpleNamespace(id=line_id, code=code, name=name, sort_order=sort_order)


LINES = [
    biz_line("b", "乙线", 20, "lid-b"),
    biz_line("a", "甲线", 10, "lid-a"),
]


def test_all_switches_on_grants_full_capability_set() -> None:
    m = capabilities_module()
    principal = Principal("u", frozenset({"lid-a", "lid-b"}))
    caps = m.compute_capabilities(principal, settings=all_on_settings(), biz_lines=LINES)
    assert caps.studio is True
    assert caps.discussion is True
    assert caps.prototype is True
    assert caps.document is True
    assert caps.review is True
    assert caps.reason_codes == []
    # 按 sort_order 输出，仅 code/name 两个字段
    assert [b.code for b in caps.biz_lines] == ["a", "b"]
    assert [b.name for b in caps.biz_lines] == ["甲线", "乙线"]


def test_biz_lines_are_intersected_with_principal_grants() -> None:
    """权限交集：未授权业务线不得出现在 E17 结果里（T12 授权矩阵）。"""
    m = capabilities_module()
    principal = Principal("u", frozenset({"lid-a"}))
    caps = m.compute_capabilities(principal, settings=all_on_settings(), biz_lines=LINES)
    assert [b.code for b in caps.biz_lines] == ["a"]


def test_master_switch_off_reports_single_reason() -> None:
    m = capabilities_module()
    principal = Principal("u", frozenset({"lid-a"}))
    caps = m.compute_capabilities(
        principal, settings=SimpleNamespace(), biz_lines=LINES
    )
    assert caps.studio is False
    assert caps.discussion is False
    assert caps.prototype is False
    assert caps.document is False
    assert caps.review is False
    assert caps.reason_codes == ["STUDIO_DISABLED"]


def test_writes_switch_gates_discussion_and_downstream_actions() -> None:
    m = capabilities_module()
    principal = Principal("u", frozenset({"lid-a"}))
    settings = all_on_settings()
    settings.studio_writes_enabled = False
    caps = m.compute_capabilities(principal, settings=settings, biz_lines=LINES)
    assert caps.studio is True
    assert caps.discussion is False
    assert caps.prototype is False
    assert caps.reason_codes == ["WRITES_DISABLED"]


def test_per_action_switches_report_their_own_reason() -> None:
    m = capabilities_module()
    principal = Principal("u", frozenset({"lid-a"}))
    settings = all_on_settings()
    settings.studio_od_enabled = False
    settings.studio_docs_enabled = False
    settings.studio_review_enabled = False
    caps = m.compute_capabilities(principal, settings=settings, biz_lines=LINES)
    assert caps.studio is True
    assert caps.discussion is True
    assert caps.prototype is False
    assert caps.document is False
    assert caps.review is False
    assert caps.reason_codes == ["OD_DISABLED", "DOCS_DISABLED", "REVIEW_DISABLED"]


def test_prototype_falls_back_to_legacy_open_design_switch() -> None:
    """未配置 studio_od_enabled 的存量配置回退旧 OD 总开关；显式值优先。"""
    m = capabilities_module()
    principal = Principal("u", frozenset({"lid-a"}))
    settings = SimpleNamespace(
        studio_enabled=True,
        studio_writes_enabled=True,
        pm_open_design_enabled=True,
        studio_docs_enabled=True,
        studio_review_enabled=True,
    )
    caps = m.compute_capabilities(principal, settings=settings, biz_lines=LINES)
    assert caps.prototype is True
    settings.studio_od_enabled = False
    caps = m.compute_capabilities(principal, settings=settings, biz_lines=LINES)
    assert caps.prototype is False


def test_no_authorized_line_disables_line_scoped_actions() -> None:
    """无授权业务线：纯讨论仍可用，画原型/写规格/评审全部禁用。"""
    m = capabilities_module()
    principal = Principal("u", frozenset())
    caps = m.compute_capabilities(
        principal, settings=all_on_settings(), biz_lines=LINES
    )
    assert caps.discussion is True
    assert caps.prototype is False
    assert caps.document is False
    assert caps.review is False
    assert caps.biz_lines == []
    assert caps.reason_codes == ["NO_BIZ_LINE"]


def test_switch_load_failure_fails_closed() -> None:
    """开关读取异常时按全部关闭处理（04 §四：开关未加载成功拒绝新增写入）。"""

    class ExplodingSettings:
        def __getattr__(self, name):  # pragma: no cover - exercised via getattr
            raise RuntimeError("config backend down")

    m = capabilities_module()
    principal = Principal("u", frozenset({"lid-a"}))
    caps = m.compute_capabilities(
        principal, settings=ExplodingSettings(), biz_lines=LINES
    )
    assert caps.studio is False
    assert caps.discussion is False
    assert caps.reason_codes == ["STUDIO_DISABLED"]


def test_result_matches_frozen_contract_model() -> None:
    """输出类型与 A01 冻结的 Capabilities 契约一致（camelCase 传输别名）。"""
    from app.schemas.studio import Capabilities

    m = capabilities_module()
    principal = Principal("u", frozenset({"lid-a"}))
    caps = m.compute_capabilities(
        principal, settings=all_on_settings(), biz_lines=LINES
    )
    assert isinstance(caps, Capabilities)
    wire = caps.model_dump(by_alias=True, mode="json")
    assert set(wire) == {
        "studio",
        "discussion",
        "prototype",
        "document",
        "review",
        "reasonCodes",
        "bizLines",
    }


def test_load_capabilities_resolves_principal_and_lines_from_db() -> None:
    """装配便捷函数：从数据库解析主体与活跃业务线（供 A14 直接挂路由）。"""
    import uuid

    from sqlalchemy import create_engine
    from sqlalchemy.orm import Session

    from app.db import Base
    from app.models.biz_line import BizLine
    import app.models  # noqa: F401  register all ORM models

    m = capabilities_module()
    engine = create_engine("sqlite://")
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        line_id = uuid.uuid4()
        db.add(BizLine(id=line_id, code="DEMO_MEMBER", name="会员业务", sort_order=10))
        db.add(BizLine(id=uuid.uuid4(), code="OTHER", name="其他", sort_order=20))
        db.flush()
        principal = Principal("u", frozenset({str(line_id)}))
        settings = all_on_settings()
        caps = m.load_capabilities(db, principal, settings=settings)
        assert [b.code for b in caps.biz_lines] == ["DEMO_MEMBER"]


def test_capabilities_http_contract(db_session, main_app_line, monkeypatch):
    from fastapi import FastAPI
    from fastapi.testclient import TestClient

    from app import config
    from app.api.v1.studio_capabilities import router
    from app.db import get_db
    from app.models.biz_line import UserBizLineGrant
    from app.studio.access import identity

    grant = UserBizLineGrant(user_id="reader", biz_line_id=UUID(main_app_line))
    db_session.add(grant)
    db_session.commit()
    app = FastAPI()
    app.include_router(router, prefix="/api/v1")
    app.dependency_overrides[get_db] = lambda: db_session
    monkeypatch.setattr(identity, "trusted_user_id", lambda: "reader")
    monkeypatch.setenv("STUDIO_ENABLED", "false")
    config.get_settings.cache_clear()
    with TestClient(app) as client:
        disabled = client.get("/api/v1/capabilities")
        assert disabled.status_code == 200
        assert disabled.json()["reasonCodes"] == ["STUDIO_DISABLED"]
        for setting in (
            "STUDIO_ENABLED",
            "STUDIO_WRITES_ENABLED",
            "STUDIO_OD_ENABLED",
            "STUDIO_DOCS_ENABLED",
            "STUDIO_REVIEW_ENABLED",
        ):
            monkeypatch.setenv(setting, "true")
        config.get_settings.cache_clear()
        response = client.get("/api/v1/capabilities")
        assert response.status_code == 200
        assert response.headers["Cache-Control"] == "no-store"
        body = response.json()
        assert body["reasonCodes"] == []
        assert all(body[key] is True for key in (
            "studio", "discussion", "prototype", "document", "review",
        ))
        assert [line["code"] for line in body["bizLines"]] == ["main_app"]

        db_session.delete(grant)
        db_session.commit()
        body = client.get("/api/v1/capabilities").json()
        assert body["bizLines"] == []
        assert body["reasonCodes"] == ["NO_BIZ_LINE"]
        assert body["discussion"] is True
        assert body["prototype"] is False
