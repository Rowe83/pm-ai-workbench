from __future__ import annotations

import uuid

import pytest
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.biz_line import BizLine
from app.models.need import Need
from app.models.need_biz_line import NeedBizLine
from app.services.need_biz_lines import list_biz_line_ids_for_need, sync_need_biz_lines


def test_sync_and_list_need_biz_lines(db_session: Session) -> None:
    lines = list(db_session.scalars(select(BizLine).limit(2)).all())
    assert len(lines) >= 2
    need = Need(
        id=f"n_{uuid.uuid4().hex[:8]}",
        name="多业务线需求",
        biz_line_id=lines[0].id,
        has_decision=True,
    )
    db_session.add(need)
    db_session.flush()

    sync_need_biz_lines(
        db_session,
        need,
        [lines[0].id, lines[1].id],
        primary_id=lines[0].id,
    )
    db_session.commit()

    ids = list_biz_line_ids_for_need(db_session, need.id)
    assert set(ids) == {lines[0].id, lines[1].id}
    rows = list(
        db_session.scalars(
            select(NeedBizLine).where(NeedBizLine.need_id == need.id)
        ).all()
    )
    assert len(rows) == 2
    assert sum(1 for row in rows if row.is_primary) == 1
    assert need.biz_line_id == lines[0].id


def test_invalid_primary_raises(db_session: Session) -> None:
    lines = list(db_session.scalars(select(BizLine).limit(2)).all())
    assert len(lines) >= 2
    need = Need(
        id=f"n_{uuid.uuid4().hex[:8]}",
        name="坏主业务线",
        biz_line_id=lines[0].id,
    )
    db_session.add(need)
    db_session.flush()
    with pytest.raises(ValueError, match="INVALID_PRIMARY_BIZ_LINE"):
        sync_need_biz_lines(
            db_session,
            need,
            [lines[0].id],
            primary_id=lines[1].id,
        )
