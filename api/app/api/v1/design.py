from __future__ import annotations

from contextlib import contextmanager
from typing import Any, Iterator
from urllib.parse import quote

from fastapi import APIRouter, Depends, HTTPException, Response
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session

from app.config import Settings, get_settings
from app.db import get_db
from app.schemas.design import (
    DesignArtifactsOut,
    DesignCreateIn,
    DesignStatusOut,
    NeedDesignOut,
)
from app.services import design_project_service as svc

from app.studio.access import guards
from app.studio.access.identity import current_principal
from app.studio.access.policy import Principal

router = APIRouter(tags=["design"])


def _raise(exc: svc.DesignError) -> None:
    raise HTTPException(status_code=exc.status_code, detail=exc.code)


def _require_enabled(settings: Settings) -> None:
    if not settings.pm_open_design_enabled:
        raise HTTPException(status_code=503, detail="OPEN_DESIGN_DISABLED")


@contextmanager
def _adapter(settings: Settings) -> Iterator[Any]:
    adapter = svc.build_adapter(settings)
    try:
        yield adapter
    finally:
        close = getattr(adapter, "close", None)
        if callable(close):
            close()


@router.get("/design/status", response_model=DesignStatusOut)
def design_status() -> DesignStatusOut:
    settings = get_settings()
    if not settings.pm_open_design_enabled:
        return DesignStatusOut(configured=False, reachable=False, detail="disabled")
    with _adapter(settings) as adapter:
        if not adapter.configured():
            return DesignStatusOut(
                configured=False, reachable=False, detail="not configured"
            )
        ping = adapter.health()
        return DesignStatusOut(
            configured=True,
            reachable=bool(ping["reachable"]),
            detail=str(ping["detail"]),
        )


@router.get("/needs/{need_id}/design", response_model=NeedDesignOut)
def read_need_design(
    need_id: str,
    db: Session = Depends(get_db),
    principal: Principal = Depends(current_principal),
) -> dict:
    guards.require_need_read(db, principal, need_id)
    settings = get_settings()
    _require_enabled(settings)
    with _adapter(settings) as adapter:
        try:
            return svc.get_design(db, need_id, adapter)
        except svc.DesignError as exc:
            _raise(exc)


@router.post("/needs/{need_id}/design", response_model=NeedDesignOut)
def create_need_design(
    need_id: str,
    payload: DesignCreateIn,
    db: Session = Depends(get_db),
    principal: Principal = Depends(current_principal),
) -> Response:
    guards.require_need_write(db, principal, need_id)
    settings = get_settings()
    _require_enabled(settings)
    with _adapter(settings) as adapter:
        try:
            body, status_code = svc.create_design(db, need_id, payload.summary, adapter)
        except svc.DesignError as exc:
            _raise(exc)
    content = NeedDesignOut.model_validate(body).model_dump(mode="json")
    return JSONResponse(content=content, status_code=status_code)


@router.post("/needs/{need_id}/design/refresh-context", response_model=NeedDesignOut)
def refresh_need_design_context(
    need_id: str,
    payload: DesignCreateIn,
    db: Session = Depends(get_db),
    principal: Principal = Depends(current_principal),
) -> dict:
    guards.require_need_write(db, principal, need_id)
    settings = get_settings()
    _require_enabled(settings)
    with _adapter(settings) as adapter:
        try:
            return svc.refresh_design_context(db, need_id, payload.summary, adapter)
        except svc.DesignError as exc:
            _raise(exc)


@router.get("/needs/{need_id}/design/artifacts", response_model=DesignArtifactsOut)
def read_need_design_artifacts(
    need_id: str,
    db: Session = Depends(get_db),
    principal: Principal = Depends(current_principal),
) -> dict:
    guards.require_need_read(db, principal, need_id)
    settings = get_settings()
    _require_enabled(settings)
    with _adapter(settings) as adapter:
        try:
            return svc.get_design_artifacts(db, need_id, adapter)
        except svc.DesignError as exc:
            _raise(exc)


@router.get("/needs/{need_id}/design/export")
def export_need_design(
    need_id: str,
    db: Session = Depends(get_db),
    principal: Principal = Depends(current_principal),
) -> Response:
    guards.require_need_read(db, principal, need_id)
    settings = get_settings()
    _require_enabled(settings)
    with _adapter(settings) as adapter:
        try:
            data, file_name = svc.export_design_html(db, need_id, adapter)
        except svc.DesignError as exc:
            _raise(exc)
    encoded = quote(file_name, safe="")
    return Response(
        content=data,
        media_type="text/html; charset=utf-8",
        headers={"Content-Disposition": f"attachment; filename*=UTF-8''{encoded}"},
    )
