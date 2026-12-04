from __future__ import annotations

import uuid
from datetime import datetime
from typing import List, Optional

from pydantic import BaseModel, ConfigDict, Field


class LibraryNavBiz(BaseModel):
    code: str
    name: str
    count: int


class LibraryNavCommon(BaseModel):
    code: str
    name: str
    count: int


class LibraryNavOut(BaseModel):
    all_count: int
    biz: List[LibraryNavBiz]
    common: List[LibraryNavCommon]


class LibraryItemOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    kind: str = "item"
    need_id: Optional[str] = None
    biz_line_id: Optional[uuid.UUID] = None
    biz_code: Optional[str] = None
    biz_name: Optional[str] = None
    scope: str
    public_space: Optional[str] = None
    type: str
    title: str
    source_kind: str
    source_uri: Optional[str] = None
    level: str
    status: str
    snippet: str
    keywords: List[str] = Field(default_factory=list)
    stale: bool
    stale_note: Optional[str] = None
    ref_count: int
    created_at: datetime
    updated_at: datetime
    body_text: Optional[str] = None
    archived_at: Optional[str] = None
    index_status: Optional[str] = None
    index_error: Optional[str] = None
    indexed_at: Optional[datetime] = None


class LibraryItemCreate(BaseModel):
    title: str = Field(min_length=1, max_length=256)
    type: str
    snippet: str = ""
    keywords: List[str] = Field(default_factory=list)
    body_text: Optional[str] = None
    biz_code: Optional[str] = None
    scope: str = "biz"
    public_space: Optional[str] = None
    source_kind: str = "upload"
    source_uri: Optional[str] = None
    level: str = "L2"
    status: str = "published"


class LibraryItemPatch(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=256)
    type: Optional[str] = None
    snippet: Optional[str] = None
    keywords: Optional[List[str]] = None
    body_text: Optional[str] = None
    source_uri: Optional[str] = None
    level: Optional[str] = None
    status: Optional[str] = None
    stale: Optional[bool] = None
    stale_note: Optional[str] = None


class LibraryItemListOut(BaseModel):
    items: List[LibraryItemOut]
    total: int
    page: int
    page_size: int


class RetrieveRequest(BaseModel):
    query: str
    need_id: Optional[str] = None
    biz_line_id: Optional[uuid.UUID] = None
    top_k: int = 8
    modes: List[str] = Field(default_factory=lambda: ["hybrid"])
    # Agent default True (biz ∪ public). Library UI search passes False.
    include_public: bool = True


class RetrieveHit(BaseModel):
    id: uuid.UUID
    title: str
    snippet: str
    level: str
    biz_line_id: Optional[uuid.UUID] = None
    scope: str
    type: str
    chunk_id: Optional[uuid.UUID] = None
    chunk_content: Optional[str] = None
    heading_path: Optional[List[str]] = None
    score: Optional[float] = None
    keywords: List[str] = Field(default_factory=list)


class RetrieveResponse(BaseModel):
    hits: List[RetrieveHit]
    biz_line_id: uuid.UUID
    mode: str
    degraded: Optional[str] = None


class CitationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    library_item_id: uuid.UUID
    consumer_type: str
    consumer_id: str
    created_at: datetime


class CitationCreate(BaseModel):
    consumer_type: str
    consumer_id: str


class RecalcRefsOut(BaseModel):
    id: uuid.UUID
    ref_count: int
    stale: bool
    stale_note: Optional[str] = None


class ReindexOut(BaseModel):
    id: uuid.UUID
    index_status: str
    chunk_count: int


class DesignSystemOut(BaseModel):
    id: str
    name: str
    version: str
    source: str
    owner: str
    updated_at: str
    sync: str
    colors: List[dict]
    fonts: List[dict]
    tokens: List[dict]
    components: List[str]
    rules: List[str]
    usage: dict


class ConnectorStatusOut(BaseModel):
    name: str
    status: str
    ok: bool
    detail: str
    last_sync: str
    interval: str
    scope: str
