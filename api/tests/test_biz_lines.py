from __future__ import annotations

from fastapi.testclient import TestClient
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.biz_line import BizLine, BizLineStatus
from app.seed.biz_lines import BIZ_LINE_SEEDS, EXPECTED_BIZ_LINE_COUNT


def test_seed_biz_line_count(db_session: Session) -> None:
    count = db_session.scalar(select(func.count()).select_from(BizLine))
    assert count == EXPECTED_BIZ_LINE_COUNT
    assert EXPECTED_BIZ_LINE_COUNT == 10

    codes = set(db_session.scalars(select(BizLine.code)).all())
    assert codes == {code for code, *_ in BIZ_LINE_SEEDS}


def test_list_active_biz_lines(client: TestClient) -> None:
    response = client.get("/api/v1/biz-lines")
    assert response.status_code == 200
    payload = response.json()
    assert len(payload) == EXPECTED_BIZ_LINE_COUNT
    assert all(item["status"] == BizLineStatus.active.value for item in payload)
    assert payload[0]["code"] == "intensive"
    assert payload[-1]["code"] == "platform"
    assert {item["code"] for item in payload} == {code for code, *_ in BIZ_LINE_SEEDS}
