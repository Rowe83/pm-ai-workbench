from __future__ import annotations

import uuid
from datetime import datetime
from typing import List, Optional

from pydantic import BaseModel, ConfigDict, Field


class NextActionOut(BaseModel):
    label: str
    act: str
    need_id: str
    disabled: bool = False


class NeedOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    biz_line_id: Optional[uuid.UUID] = None
    biz_line_ids: List[uuid.UUID] = Field(default_factory=list)
    biz_code: Optional[str] = None
    biz_name: Optional[str] = None
    owner_id: str
    has_decision: bool
    proto_ready: bool
    proto_final: bool
    doc_ready: bool
    pkg_ready: bool
    tracking_ready: bool
    ui_link: Optional[str] = None
    archived: bool
    stage: int
    stage_label: str
    next_action: NextActionOut
    source_thread_id: Optional[str] = None
    source_thread_title: Optional[str] = None
    created_at: datetime
    updated_at: datetime


class NeedListOut(BaseModel):
    items: List[NeedOut]
    total: int


class NeedCreate(BaseModel):
    name: str = Field(min_length=1, max_length=256)
    id: Optional[str] = Field(default=None, max_length=64)
    biz_code: Optional[str] = None
    owner_id: str = "dev-user"
    has_decision: bool = False
    proto_ready: bool = False
    proto_final: bool = False
    doc_ready: bool = False
    pkg_ready: bool = False
    tracking_ready: bool = False
    ui_link: Optional[str] = None
    archived: bool = False


class NeedPatch(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=256)
    biz_code: Optional[str] = None
    biz_line_ids: Optional[List[uuid.UUID]] = None
    primary_biz_line_id: Optional[uuid.UUID] = None
    owner_id: Optional[str] = None
    has_decision: Optional[bool] = None
    proto_ready: Optional[bool] = None
    proto_final: Optional[bool] = None
    doc_ready: Optional[bool] = None
    pkg_ready: Optional[bool] = None
    tracking_ready: Optional[bool] = None
    ui_link: Optional[str] = None
    archived: Optional[bool] = None
