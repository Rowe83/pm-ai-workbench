"""Access-layer test fixtures: seeded legacy routes plus second principals.

根 conftest 提供 client/db_session（内存库 + 旧种子）。这里补第二主体：
通过 dependency_overrides 把 current_principal 换成受控 Principal，
等价于可信身份接入后的另一名用户，用于验证旧路由守卫的隔离语义。
"""
from __future__ import annotations

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.main import app as fastapi_app
from app.models.biz_line import BizLine
from app.studio.access.identity import current_principal
from app.studio.access.policy import Principal


def line_id(db: Session, code: str) -> str:
    line = db.scalar(select(BizLine).where(BizLine.code == code))
    assert line is not None, f"biz line {code} missing in seed"
    return str(line.id)


@pytest.fixture()
def main_app_line(db_session: Session) -> str:
    return line_id(db_session, "main_app")


@pytest.fixture()
def value_added_line(db_session: Session) -> str:
    return line_id(db_session, "value_added")


@pytest.fixture()
def platform_line(db_session: Session) -> str:
    return line_id(db_session, "platform")


class PrincipalClient:
    def __init__(self, client: TestClient, principal: Principal) -> None:
        self.client = client
        self.principal = principal

    def __getattr__(self, name: str):
        call = getattr(self.client, name)

        def request(*args, **kwargs):
            with pytest.MonkeyPatch.context() as patch:
                patch.setitem(
                    fastapi_app.dependency_overrides,
                    current_principal,
                    lambda: self.principal,
                )
                return call(*args, **kwargs)

        return request


@pytest.fixture()
def reader_client(client: TestClient, main_app_line: str) -> PrincipalClient:
    return PrincipalClient(client, Principal("reader", frozenset({main_app_line})))


@pytest.fixture()
def other_line_client(client: TestClient, value_added_line: str) -> PrincipalClient:
    return PrincipalClient(client, Principal("carol", frozenset({value_added_line})))


@pytest.fixture()
def author_client(client: TestClient, main_app_line: str) -> PrincipalClient:
    return PrincipalClient(client, Principal("author-x", frozenset({main_app_line})))
