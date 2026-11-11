from __future__ import annotations

from datetime import datetime
from typing import Any, List, Optional

from pydantic import BaseModel, ConfigDict, Field


class DecisionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    need_id: str
    thread_id: Optional[str] = None
    title: str
    version: str
    decided: List[Any]
    rejected: List[Any]
    pending: List[Any]
    sources: List[Any]
    revision: int
    created_at: datetime
    updated_at: datetime


class DecisionCreate(BaseModel):
    title: Optional[str] = None
    version: str = "v1"
    thread_id: Optional[str] = None
    decided: List[Any] = Field(default_factory=list)
    rejected: List[Any] = Field(default_factory=list)
    pending: List[Any] = Field(default_factory=list)
    sources: List[Any] = Field(default_factory=list)


class DecisionPatch(BaseModel):
    title: Optional[str] = None
    version: Optional[str] = None
    thread_id: Optional[str] = None
    decided: Optional[List[Any]] = None
    rejected: Optional[List[Any]] = None
    pending: Optional[List[Any]] = None
    sources: Optional[List[Any]] = None


class DeltaAcceptIn(BaseModel):
    decided: List[Any] = Field(default_factory=list)
    pending: List[Any] = Field(default_factory=list)


class DeltaRejectIn(BaseModel):
    items: List[Any] = Field(default_factory=list)
