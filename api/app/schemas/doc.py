from __future__ import annotations

from typing import Any, Dict, Literal, Optional

from pydantic import BaseModel

GapCode = Literal[
    "MISSING_ACCEPTANCE",
    "UNCLEAR_SCOPE",
    "NO_DECISION_LINK",
    "GENERATION_FAILED",
]


class Gap(BaseModel):
    code: GapCode
    message: str
    ref: Optional[Dict[str, str]] = None


class DocAgentInput(BaseModel):
    decision: Optional[Dict[str, Any]] = None
    document: Dict[str, Any]
