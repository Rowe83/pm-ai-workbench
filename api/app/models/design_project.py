from __future__ import annotations

import enum
import uuid
from datetime import datetime
from typing import Optional

from sqlalchemy import DateTime, Enum, ForeignKey, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column
from sqlalchemy.types import Uuid

from app.db import Base


def _str_enum(enum_cls: type[enum.Enum], name: str) -> Enum:
    return Enum(
        enum_cls,
        name=name,
        native_enum=False,
        values_callable=lambda cls: [item.value for item in cls],
    )


class DesignProjectStatus(str, enum.Enum):
    creating = "creating"
    ready = "ready"
    failed = "failed"


class DesignProject(Base):
    """Need ↔ Open Design project binding (1:1)."""

    __tablename__ = "design_projects"

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    need_id: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("needs.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
        index=True,
    )
    od_project_id: Mapped[str] = mapped_column(
        String(128), nullable=False, unique=True, index=True
    )
    od_conversation_id: Mapped[str] = mapped_column(String(128), nullable=False)
    context_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    context_text: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[DesignProjectStatus] = mapped_column(
        _str_enum(DesignProjectStatus, "design_project_status"),
        nullable=False,
        default=DesignProjectStatus.creating,
    )
    last_error: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )
