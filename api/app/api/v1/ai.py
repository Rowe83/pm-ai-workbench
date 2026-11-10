from __future__ import annotations

from fastapi import APIRouter, HTTPException

from app.agents.gateway import AiGatewayError, get_ai_gateway
from app.schemas.gateway import GatewayPingOut, GatewayStatusOut

router = APIRouter(prefix="/ai", tags=["ai"])


@router.get("/status", response_model=GatewayStatusOut)
def ai_status() -> dict:
    return get_ai_gateway().status()


@router.post("/ping", response_model=GatewayPingOut)
def ai_ping() -> dict:
    try:
        return get_ai_gateway().ping()
    except AiGatewayError as exc:
        raise HTTPException(status_code=502, detail=exc.code) from exc
