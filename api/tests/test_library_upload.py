from __future__ import annotations

import uuid

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.agents import gateway as gateway_mod
from app.config import get_settings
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


def test_upload_markdown_parses_body(
    client: TestClient, db_session: Session
) -> None:
    line = db_session.scalars(select(BizLine)).first()
    assert line is not None
    files = {
        "file": (
            "policy.md",
            "# 验证码\n\n单日频控 10 次。".encode("utf-8"),
            "text/markdown",
        ),
    }
    data = {
        "title": "验证码政策",
        "type": "clause",
        "biz_code": line.code,
        "level": "L2",
    }
    response = client.post("/api/v1/library/items/upload", data=data, files=files)
    assert response.status_code == 201, response.text
    payload = response.json()
    assert "频控" in (payload.get("body_text") or "")
    assert "keywords" in payload
    item = db_session.get(LibraryItem, uuid.UUID(payload["id"]))
    assert item is not None
    assert item.body_text and "验证码" in item.body_text


def test_upload_rejects_unsupported(
    client: TestClient, db_session: Session
) -> None:
    line = db_session.scalars(select(BizLine)).first()
    assert line is not None
    files = {"file": ("x.png", b"\x89PNG", "image/png")}
    data = {
        "title": "图",
        "type": "clause",
        "biz_code": line.code,
    }
    response = client.post("/api/v1/library/items/upload", data=data, files=files)
    assert response.status_code == 400
    assert response.json()["detail"] == "UNSUPPORTED_FILE_TYPE"
