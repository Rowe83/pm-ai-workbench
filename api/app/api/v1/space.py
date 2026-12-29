from __future__ import annotations

from fastapi import APIRouter

from app.config import get_settings
from app.schemas.space import GitLabStatusOut
from app.space.gitlab_adapter import GitLabAdapter

router = APIRouter(prefix="/space", tags=["space"])


@router.get("/gitlab-status", response_model=GitLabStatusOut)
def gitlab_status() -> GitLabStatusOut:
    settings = get_settings()
    with GitLabAdapter(
        base_url=settings.pm_gitlab_base_url,
        token=settings.pm_gitlab_token,
    ) as adapter:
        if not adapter.configured():
            return GitLabStatusOut(
                configured=False,
                reachable=False,
                detail="GitLab is not configured",
            )
        ping = adapter.ping()
        return GitLabStatusOut(
            configured=True,
            reachable=bool(ping["reachable"]),
            detail=str(ping["detail"]),
        )
