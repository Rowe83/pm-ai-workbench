from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.models.decision import Decision
from app.models.need import Need
from app.models.need_message import NeedMessage
from app.models.proto import Proto
from app.models.studio import (
    StudioArtifact,
    StudioHistory,
    StudioJob,
    StudioNeedState,
    StudioProposal,
    StudioReview,
    StudioSnapshot,
)
from app.models.thread import Thread, ThreadStatus
from app.services.proto_service import NeedNotFound

# studio 对象以 RESTRICT 外键引用需求（01 §二）：涉及评审、成果、运行
# 的需求不允许旧入口硬删，另行归档。
_STUDIO_REFERENCE_MODELS = (
    StudioNeedState,
    StudioJob,
    StudioSnapshot,
    StudioArtifact,
    StudioProposal,
    StudioReview,
    StudioHistory,
)


class NeedDeleteRestricted(Exception):
    """需求被 studio 对象引用，旧硬删入口应返回 409（01 §二）。"""

    code = "NEED_IN_USE"


def delete_need(db: Session, need_id: str) -> None:
    """Hard-delete a need; threads are unbound and reopened, logs are kept.

    Child rows (protos / need_messages / decisions) are removed explicitly so
    behaviour does not depend on the DB enforcing ``ON DELETE CASCADE``
    (SQLite does not by default).

    被 studio 托管的需求（存在 studio_need_state 或任何 studio 引用）
    抛 NeedDeleteRestricted，由路由映射为 409 NEED_IN_USE。
    """
    need = db.get(Need, need_id)
    if need is None:
        raise NeedNotFound
    for model in _STUDIO_REFERENCE_MODELS:
        referenced = db.scalar(
            select(model.need_id).where(model.need_id == need_id).limit(1)
        )
        if referenced is not None:
            raise NeedDeleteRestricted(need_id)
    threads = db.scalars(select(Thread).where(Thread.need_id == need_id)).all()
    for thread in threads:
        thread.need_id = None
        thread.status = ThreadStatus.open
        thread.updated_at = datetime.now(timezone.utc)
    for model in (Proto, NeedMessage, Decision):
        db.execute(delete(model).where(model.need_id == need_id))
    db.delete(need)
    db.commit()
