from __future__ import annotations

import uuid
from datetime import datetime
from typing import Optional

from sqlalchemy import Boolean, DateTime, ForeignKey, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column
from sqlalchemy.types import Uuid

from app.db import Base


class Need(Base):
    """Need pipeline row: retrieve auth, archive projection, stage flags."""

    __tablename__ = "needs"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    name: Mapped[str] = mapped_column(String(256), nullable=False)
    biz_line_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("biz_lines.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    owner_id: Mapped[str] = mapped_column(
        String(64), nullable=False, default="dev-user"
    )
    # Denormalized until Decision CRUD (D.2) owns the source of truth.
    has_decision: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    proto_ready: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    proto_final: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    doc_ready: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    pkg_ready: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    tracking_ready: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    ui_link: Mapped[Optional[str]] = mapped_column(String(512), nullable=True)
    space_project_id: Mapped[Optional[str]] = mapped_column(
        String(64),
        ForeignKey("space_projects.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    archived: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    archive_meta: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )
