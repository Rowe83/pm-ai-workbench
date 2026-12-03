from __future__ import annotations

import uuid
from typing import List, Optional

from pydantic import BaseModel


class LibraryRefOut(BaseModel):
    library_item_id: uuid.UUID
    title: str
    biz_name: Optional[str] = None
    chunk_count: int


class LibraryRefListOut(BaseModel):
    items: List[LibraryRefOut]
    total: int
