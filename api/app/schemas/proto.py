from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any

from pydantic import BaseModel, Field

from app.schemas.need_message import NeedMessageOut


class ProtoOut(BaseModel):
    id: uuid.UUID
    need_id: str
    status: str
    version: int
    document: dict[str, Any]
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class ProtoGenerateOut(BaseModel):
    proto: ProtoOut
    message: NeedMessageOut