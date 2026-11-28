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


class ProtoGenerateIn(BaseModel):
    layoutIntent: Optional[str] = None


class ProtoGenerateOut(BaseModel):
    proto: ProtoOut
    message: NeedMessageOut


class ProtoFinalizeOut(BaseModel):
    proto: ProtoOut
    message: Optional[NeedMessageOut] = None


class ProtoNlPatchIn(BaseModel):
    message: str
    focusElementId: Optional[str] = None
    pageId: Optional[str] = None


class ProtoTreePatchIn(BaseModel):
    message: str
    focusNodeId: Optional[str] = None
    focusElementId: Optional[str] = None
    pageId: Optional[str] = None


class ProtoChangeOut(BaseModel):
    id: str
    text: str
    kind: str
    scope: str
    source: str
    at: str
    by: str


class ProtoNlPatchOut(BaseModel):
    proto: ProtoOut
    change: ProtoChangeOut
    assistant_text: str


class ProtoTreePatchOut(BaseModel):
    proto: ProtoOut
    change: ProtoChangeOut
    assistant_text: str


class ProtoUndoOut(BaseModel):
    proto: ProtoOut
    change: Optional[ProtoChangeOut] = None
    assistant_text: Optional[str] = None