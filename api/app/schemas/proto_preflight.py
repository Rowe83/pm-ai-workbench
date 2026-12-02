from __future__ import annotations

from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, ConfigDict


class PreflightIssue(BaseModel):
    model_config = ConfigDict(frozen=True)

    severity: Literal["error", "warning"]
    code: str
    message: str
    ref: Optional[Dict[str, Any]] = None


class PreflightOut(BaseModel):
    ok: bool
    errors: List[PreflightIssue]
    warnings: List[PreflightIssue]