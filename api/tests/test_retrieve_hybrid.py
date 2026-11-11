from __future__ import annotations

import pytest
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.agents import gateway as gateway_mod
from app.agents.gateway import AiGatewayError, get_ai_gateway
from app.config import get_settings
from app.knowledge.indexing import reindex_library_item
from app.knowledge.retrieve import retrieve
from app.models.biz_line import BizLine
from app.models.library import LibraryItem, RetrievalMode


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
