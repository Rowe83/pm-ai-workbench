from __future__ import annotations

from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, Field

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


DocStreamErrorCode = Literal[
    "PROTO_NOT_FINAL",
    "PROTO_NOT_FOUND",
    "NEED_NOT_FOUND",
    "DOC_GENERATION_FAILED",
]


class DocTokenEvent(BaseModel):
    delta: str


class DocGapsEvent(BaseModel):
    gaps: List[Gap]


class DocDoneEvent(BaseModel):
    message_id: str = Field(serialization_alias="messageId")


class DocErrorEvent(BaseModel):
    code: DocStreamErrorCode
    message: str
