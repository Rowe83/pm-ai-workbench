from __future__ import annotations

from datetime import datetime
from typing import List, Optional

from pydantic import BaseModel, ConfigDict, Field


class InboxCreate(BaseModel):
    title: str = Field(default="", max_length=256)


class InboxItemOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    title: str
    source: str
    tag: str
    rice: str
    detail: Optional[str] = None
    need_id: Optional[str] = None
    created_at: datetime
    updated_at: datetime


class InboxListOut(BaseModel):
    items: List[InboxItemOut]
    total: int
    duplicate_hint_count: int


class InboxPromoteOut(BaseModel):
    need_id: str
