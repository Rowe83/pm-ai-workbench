from __future__ import annotations

import uuid
from datetime import datetime
from typing import List, Optional

from pydantic import BaseModel, ConfigDict, Field


class ThreadCreate(BaseModel):
    title: Optional[str] = None


class ThreadPatch(BaseModel):
    title: Optional[str] = None
    picked: Optional[List[str]] = None


class ThreadMessageCreate(BaseModel):
    content: str
    chunk_ids: Optional[List[uuid.UUID]] = None
    retrieve_query: Optional[str] = None
    biz_line_id: Optional[uuid.UUID] = None


class ThreadMessageOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    role: str
    content: str
    created_at: datetime


class ThreadSummaryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    title: str
    mode: str
    status: str
    need_id: Optional[str] = None
    picked: List[str] = Field(default_factory=list)
    updated_at: datetime


class ThreadDetailOut(ThreadSummaryOut):
    messages: List[ThreadMessageOut] = Field(default_factory=list)
    created_at: datetime


class ThreadListOut(BaseModel):
    items: List[ThreadSummaryOut]
    total: int

class AttachNeedIn(BaseModel):
    title: Optional[str] = None
    biz_code: Optional[str] = None
    additional_biz_codes: Optional[List[str]] = None


class AttachNeedOut(BaseModel):
    need_id: str
    decision_id: str
    thread: ThreadSummaryOut
