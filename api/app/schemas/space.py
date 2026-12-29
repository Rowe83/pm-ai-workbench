from __future__ import annotations

from pydantic import BaseModel


class GitLabStatusOut(BaseModel):
    configured: bool
    reachable: bool
    detail: str
