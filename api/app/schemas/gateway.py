from __future__ import annotations

from pydantic import BaseModel


class GatewayStatusOut(BaseModel):
    mode: str
    model: str
    base_url_configured: bool
    has_api_key: bool


class GatewayPingOut(BaseModel):
    ok: bool
    mode: str
    model: str
    latency_ms: int
    detail: str
