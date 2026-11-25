from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any, List, Literal, Optional

from pydantic import BaseModel, Field, field_validator


ClientCommand = Literal["gen_proto", "gen_doc", "finalize_proto"]


class NeedMessageCreate(BaseModel):
    content: str
    client_command: Optional[ClientCommand] = None

    @field_validator("content")
    @classmethod
    def content_not_blank(cls, value: str) -> str:
        if not value or not value.strip():
            raise ValueError("content must not be blank")
        return value


class NeedMessageOut(BaseModel):
    id: uuid.UUID
    need_id: str
    role: str
    content: str
    meta: Optional[dict[str, Any]] = None
    created_at: datetime

    model_config = {"from_attributes": True}


class NeedMessageListOut(BaseModel):
    messages: List[NeedMessageOut]


class NeedMessagePostOut(BaseModel):
    messages: List[NeedMessageOut] = Field(min_length=2, max_length=2)