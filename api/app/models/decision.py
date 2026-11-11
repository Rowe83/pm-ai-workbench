from __future__ import annotations

from datetime import datetime
from typing import Any, List, Optional

from sqlalchemy import DateTime, ForeignKey, Integer, String, func
from sqlalchemy.orm import Mapped, mapped_column
from sqlalchemy.types import JSON

from app.db import Base


class Decision(Base):
    """Formal decision record for a Need (1:1)."""

    __tablename__ = "decisions"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    need_id: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("needs.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
        index=True,
    )
    thread_id: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    title: Mapped[str] = mapped_column(String(256), nullable=False)
    version: Mapped[str] = mapped_column(String(32), nullable=False, default="v1")
    decided: Mapped[List[Any]] = mapped_column(JSON, nullable=False, default=list)
    rejected: Mapped[List[Any]] = mapped_column(JSON, nullable=False, default=list)
    pending: Mapped[List[Any]] = mapped_column(JSON, nullable=False, default=list)
    sources: Mapped[List[Any]] = mapped_column(JSON, nullable=False, default=list)
    revision: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )
