from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.models.decision import Decision
from app.models.need import Need
from app.models.need_message import NeedMessage
from app.models.proto import Proto
from app.models.thread import Thread, ThreadStatus
from app.services.proto_service import NeedNotFound


def delete_need(db: Session, need_id: str) -> None:
    """Hard-delete a need; threads are unbound and reopened, logs are kept.

    Child rows (protos / need_messages / decisions) are removed explicitly so
    behaviour does not depend on the DB enforcing ``ON DELETE CASCADE``
    (SQLite does not by default).
    """
    need = db.get(Need, need_id)
    if need is None:
        raise NeedNotFound
    threads = db.scalars(select(Thread).where(Thread.need_id == need_id)).all()
    for thread in threads:
        thread.need_id = None
        thread.status = ThreadStatus.open
        thread.updated_at = datetime.now(timezone.utc)
    for model in (Proto, NeedMessage, Decision):
        db.execute(delete(model).where(model.need_id == need_id))
    db.delete(need)
    db.commit()
