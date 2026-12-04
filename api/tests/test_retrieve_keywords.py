from __future__ import annotations

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.agents import gateway as gateway_mod
from app.config import get_settings
from app.knowledge.indexing import reindex_library_item
from app.models.biz_line import BizLine
from app.models.library import LibraryItem


@pytest.fixture(autouse=True)
def _force_stub_gateway(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("PM_AI_GATEWAY_MODE", "stub")
    get_settings.cache_clear()
    gateway_mod.get_ai_gateway.cache_clear()
    yield
    get_settings.cache_clear()
    gateway_mod.get_ai_gateway.cache_clear()


def test_retrieve_hit_includes_keywords(
    client: TestClient, db_session: Session
) -> None:
    item = db_session.scalars(
        select(LibraryItem).where(
            or_(
                LibraryItem.title.ilike("%验证码%"),
                LibraryItem.snippet.ilike("%验证码%"),
            )
        )
    ).first()
    assert item is not None

    item.keywords = ["验证码", "登录"]
    item.body_text = "验证码登录：用户输入手机验证码完成登录校验。"
    item.snippet = "手机验证码登录"
    db_session.commit()
    reindex_library_item(db_session, item.id)

    platform = db_session.scalar(select(BizLine).where(BizLine.code == "platform"))
    assert platform is not None
    biz_line_id = item.biz_line_id or platform.id

    response = client.post(
        "/api/v1/library/retrieve",
        json={
            "query": "验证码登录",
            "biz_line_id": str(biz_line_id),
            "modes": ["hybrid"],
            "include_public": False,
        },
    )
    assert response.status_code == 200
    hits = response.json()["hits"]
    assert len(hits) >= 1
    assert "验证码" in hits[0]["keywords"]
