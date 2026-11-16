from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.thread import (
    Thread,
    ThreadMessage,
    ThreadMessageRole,
    ThreadMode,
    ThreadStatus,
)


def test_thread_and_message_persist(db_session: Session) -> None:
    thread = Thread(
        title="新对话",
        mode=ThreadMode.solo,
        status=ThreadStatus.open,
        picked=["点A"],
    )
    db_session.add(thread)
    db_session.flush()
    db_session.add(
        ThreadMessage(
            thread_id=thread.id,
            role=ThreadMessageRole.user,
            content="你好",
        )
    )
    db_session.commit()

    loaded = db_session.scalar(select(Thread).where(Thread.id == thread.id))
    assert loaded is not None
    assert loaded.mode == ThreadMode.solo
    assert loaded.picked == ["点A"]
    msgs = list(
        db_session.scalars(
            select(ThreadMessage).where(ThreadMessage.thread_id == thread.id)
        ).all()
    )
    assert len(msgs) == 1
    assert msgs[0].role == ThreadMessageRole.user