from __future__ import annotations

import os

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.config import get_settings
from app.db import Base, get_db
from app.main import app as fastapi_app
import app.models  # noqa: F401
from app.seed.biz_lines import seed_biz_lines
from app.seed.decisions import seed_decisions
from app.seed.library_items import seed_library_items
from app.seed.needs import seed_needs


@pytest.fixture(autouse=True)
def default_gateway_stub_mode(monkeypatch: pytest.MonkeyPatch) -> None:
    if not os.environ.get("PM_AI_GATEWAY_MODE"):
        monkeypatch.setenv("PM_AI_GATEWAY_MODE", "stub")
    get_settings.cache_clear()


@pytest.fixture()
def db_session(monkeypatch: pytest.MonkeyPatch) -> Session:
    monkeypatch.setenv("AUTO_SEED_BIZ_LINES", "false")
    get_settings.cache_clear()

    engine = create_engine(
        "sqlite+pysqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(bind=engine)
    SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)
    session = SessionLocal()
    seed_biz_lines(session)
    seed_library_items(session)
    seed_needs(session)
    seed_decisions(session)
    try:
        yield session
    finally:
        session.close()
        Base.metadata.drop_all(bind=engine)
        get_settings.cache_clear()


@pytest.fixture()
def client(db_session: Session) -> TestClient:
    def _override_db():
        try:
            yield db_session
        finally:
            pass

    fastapi_app.dependency_overrides[get_db] = _override_db
    with TestClient(fastapi_app) as test_client:
        yield test_client
    fastapi_app.dependency_overrides.clear()
