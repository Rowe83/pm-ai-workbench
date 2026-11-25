from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any, Dict, Optional

from pydantic import BaseModel

from app.schemas.need_message import NeedMessageOut


class ProtoOut(BaseModel):
    id: uuid.UUID
    need_id: str
    status: str
    version: int
    document: Dict[str, Any]
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class ProtoPatchIn(BaseModel):
    document: Dict[str, Any]


class ProtoGenerateOut(BaseModel):
    proto: ProtoOut
    message: NeedMessageOut


class ProtoFinalizeOut(BaseModel):
    proto: ProtoOut
    message: Optional[NeedMessageOut] = None