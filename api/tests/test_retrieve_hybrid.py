from __future__ import annotations

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.agents import gateway as gateway_mod
from app.agents.gateway import AiGatewayError, get_ai_gateway
from app.config import get_settings
from app.knowledge.indexing import reindex_library_item
from app.knowledge.retrieve import retrieve
from app.models.biz_line import BizLine
from app.models.library import (
    ItemScope,
    LibraryItem,
    PublicSpace,
    RetrievalMode,
)


@pytest.fixture(autouse=True)
def _force_stub_gateway(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("PM_AI_GATEWAY_MODE", "stub")
    get_settings.cache_clear()
    gateway_mod.get_ai_gateway.cache_clear()
    yield
    get_settings.cache_clear()
    gateway_mod.get_ai_gateway.cache_clear()


def _main_app_item(db_session: Session) -> LibraryItem:
    item = db_session.scalars(
        select(LibraryItem).where(
            or_(
                LibraryItem.title.ilike("%验证码%"),
                LibraryItem.snippet.ilike("%验证码%"),
            )
        )
    ).first()
    assert item is not None
    return item


def test_hybrid_retrieve_returns_chunk_hit(db_session: Session) -> None:
    item = _main_app_item(db_session)
    item.body_text = (
        "# 验证码\n\n"
        "单号码频控 10 次/日，超限返回 UNIQUE_HYBRID_TOKEN_429。\n"
    )
    db_session.commit()
    reindex_library_item(db_session, item.id)

    hits, resolved, mode, degraded = retrieve(
        db_session,
        query="UNIQUE_HYBRID_TOKEN_429 频控",
        need_id="d1",
        top_k=8,
        mode=RetrievalMode.hybrid,
    )
    assert mode == RetrievalMode.hybrid
    assert degraded is None
    assert resolved == item.biz_line_id
    assert any(
        hit.get("chunk_content") and "UNIQUE_HYBRID_TOKEN_429" in hit["chunk_content"]
        for hit in hits
    )

    platform = db_session.scalar(select(BizLine).where(BizLine.code == "platform"))
    foreign = db_session.scalar(
        select(LibraryItem).where(LibraryItem.biz_line_id == platform.id)
    )
    assert foreign is not None
    assert all(hit["id"] != foreign.id for hit in hits)


def test_hybrid_degrades_when_embed_fails(
    db_session: Session, monkeypatch
) -> None:
    item = _main_app_item(db_session)
    item.body_text = "验证码框在手机号校验通过后才可点击。DEGRADE_TOKEN_XYZ"
    db_session.commit()
    reindex_library_item(db_session, item.id)

    gateway = get_ai_gateway()

    def _boom(_texts):
        raise AiGatewayError("GATEWAY_EMBED", "forced failure")

    monkeypatch.setattr(gateway, "embed", _boom)

    hits, _resolved, mode, degraded = retrieve(
        db_session,
        query="DEGRADE_TOKEN_XYZ",
        need_id="d1",
        top_k=8,
        mode=RetrievalMode.hybrid,
    )
    assert mode == RetrievalMode.hybrid
    assert degraded == "embed"
    assert len(hits) >= 1
    assert any(
        "DEGRADE_TOKEN_XYZ" in (hit.get("chunk_content") or hit["snippet"])
        for hit in hits
    )


def test_library_biz_only_excludes_public_design(db_session: Session) -> None:
    platform = db_session.scalar(select(BizLine).where(BizLine.code == "platform"))
    assert platform is not None
    sms = db_session.scalar(
        select(LibraryItem).where(LibraryItem.title == "短信服务商接口文档")
    )
    design = db_session.scalar(
        select(LibraryItem).where(LibraryItem.title.ilike("%设计系统%"))
    )
    assert sms is not None and design is not None
    assert design.scope == ItemScope.public
    assert design.public_space == PublicSpace.design

    sms.body_text = "验证码短信：单号码频控 10 次/日，超限返回 429"
    design.body_text = "色板 / 字号 / Token / 组件规范；原型主色只从这里取"
    db_session.commit()
    reindex_library_item(db_session, sms.id)
    reindex_library_item(db_session, design.id)

    hits_agent, _, _, _ = retrieve(
        db_session,
        query="验证码频控",
        biz_line_id=platform.id,
        top_k=8,
        mode=RetrievalMode.hybrid,
        include_public=True,
    )
    # Agent corpus may still see design if vectors rank it; lexical gate should drop it.
    assert any(hit["id"] == sms.id for hit in hits_agent)
    assert all(hit["id"] != design.id for hit in hits_agent)

    hits_ui, _, _, _ = retrieve(
        db_session,
        query="验证码频控",
        biz_line_id=platform.id,
        top_k=8,
        mode=RetrievalMode.hybrid,
        include_public=False,
    )
    assert any(hit["id"] == sms.id for hit in hits_ui)
    assert all(hit["id"] != design.id for hit in hits_ui)
    assert all(hit.get("scope") != "public" for hit in hits_ui)


def test_hybrid_drops_vector_hit_without_lexical_overlap(
    db_session: Session,
) -> None:
    platform = db_session.scalar(select(BizLine).where(BizLine.code == "platform"))
    assert platform is not None
    design = db_session.scalar(
        select(LibraryItem).where(LibraryItem.title.ilike("%设计系统%"))
    )
    assert design is not None
    design.body_text = "色板 / 字号 / Token / 组件规范；原型主色只从这里取"
    db_session.commit()
    reindex_library_item(db_session, design.id)

    # Only design in public corpus for this query — no lexical overlap with 验证码频控
    hits, _, _, _ = retrieve(
        db_session,
        query="验证码频控UNIQUE_NO_MATCH_ZZZ",
        biz_line_id=platform.id,
        top_k=8,
        mode=RetrievalMode.hybrid,
        include_public=True,
    )
    assert all(hit["id"] != design.id for hit in hits)


def test_api_include_public_false(client: TestClient, db_session: Session) -> None:
    platform = db_session.scalar(select(BizLine).where(BizLine.code == "platform"))
    assert platform is not None
    sms = db_session.scalar(
        select(LibraryItem).where(LibraryItem.title == "短信服务商接口文档")
    )
    assert sms is not None
    sms.body_text = "验证码短信：单号码频控 10 次/日"
    db_session.commit()
    reindex_library_item(db_session, sms.id)

    response = client.post(
        "/api/v1/library/retrieve",
        json={
            "query": "验证码频控",
            "biz_line_id": str(platform.id),
            "modes": ["hybrid"],
            "include_public": False,
        },
    )
    assert response.status_code == 200
    titles = [hit["title"] for hit in response.json()["hits"]]
    assert "短信服务商接口文档" in titles
    assert all("设计系统" not in title for title in titles)


def test_synonym_query_hits_verification_code_item(db_session: Session) -> None:
    item = _main_app_item(db_session)
    item.body_text = "# 验证码\n\n用户输入手机验证码完成登录校验。"
    item.snippet = "手机验证码登录"
    db_session.commit()
    reindex_library_item(db_session, item.id)

    hits, _resolved, _mode, _degraded = retrieve(
        db_session,
        query="短信码",
        need_id="d1",
        top_k=8,
        mode=RetrievalMode.hybrid,
    )
    assert any(hit["id"] == item.id for hit in hits)
