from __future__ import annotations

import uuid
from typing import Optional

from pydantic import BaseModel, ConfigDict


class BizLineOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    code: str
    name: str
    description: Optional[str] = None
    status: str
    kind: str
    sort_order: int
