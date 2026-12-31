"""E17 的 HTTP 入口，由主路由装配。"""
from fastapi import APIRouter, Depends, Response
from sqlalchemy.orm import Session

from app.db import get_db
from app.schemas.studio import Capabilities
from app.studio.access.capabilities import load_capabilities
from app.studio.access.identity import resolve_principal
from app.studio.access.policy import Principal

router = APIRouter(tags=["studio"])


@router.get("/capabilities", response_model=Capabilities)
def get_capabilities(
    response: Response,
    db: Session = Depends(get_db),
    principal: Principal = Depends(resolve_principal),
) -> Capabilities:
    response.headers["Cache-Control"] = "no-store"
    return load_capabilities(db, principal)
