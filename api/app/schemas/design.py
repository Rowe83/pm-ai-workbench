from __future__ import annotations

from typing import List, Optional

from pydantic import BaseModel


class DesignCreateIn(BaseModel):
    summary: str


class DesignBindingOut(BaseModel):
    od_project_id: str
    od_conversation_id: str
    status: str


class DesignArtifactsOut(BaseModel):
    entry: Optional[str]
    files: List[str]


class NeedDesignOut(BaseModel):
    state: str
    need: dict
    context_changed: bool
    binding: Optional[DesignBindingOut] = None
    artifacts: Optional[DesignArtifactsOut] = None
    editor_url: Optional[str] = None
    error: Optional[str] = None


class DesignStatusOut(BaseModel):
    configured: bool
    reachable: bool
    detail: str
