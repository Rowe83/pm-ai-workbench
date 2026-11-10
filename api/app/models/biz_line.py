from __future__ import annotations

import enum
import uuid
from datetime import datetime
from typing import Optional

from sqlalchemy import DateTime, Enum, ForeignKey, Integer, String, Text, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy.types import Uuid

from app.db import Base


class BizLineStatus(str, enum.Enum):
    active = "active"
    disabled = "disabled"


class BizLineKind(str, enum.Enum):
    business = "business"


class BizLine(Base):
    __tablename__ = "biz_lines"

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    code: Mapped[str] = mapped_column(String(64), unique=True, nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(128), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    owner_user_id: Mapped[Optional[uuid.UUID]] = mapped_column(Uuid(as_uuid=True), nullable=True)
    status: Mapped[BizLineStatus] = mapped_column(
        Enum(
            BizLineStatus,
            name="biz_line_status",
            native_enum=False,
            values_callable=lambda enum_cls: [item.value for item in enum_cls],
        ),
        nullable=False,
        default=BizLineStatus.active,
    )
    kind: Mapped[BizLineKind] = mapped_column(
        Enum(
            BizLineKind,
            name="biz_line_kind",
            native_enum=False,
            values_callable=lambda enum_cls: [item.value for item in enum_cls],
        ),
        nullable=False,
        default=BizLineKind.business,
    )
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )

    grants: Mapped[list[UserBizLineGrant]] = relationship(
        back_populates="biz_line", cascade="all, delete-orphan"
    )


class UserBizLineGrant(Base):
    """User × biz-line authorization. Dev mode may skip checks and treat all as granted."""

    __tablename__ = "user_biz_line_grants"
    __table_args__ = (
        UniqueConstraint("user_id", "biz_line_id", name="uq_user_biz_line_grant"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    user_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    biz_line_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("biz_lines.id", ondelete="CASCADE"),
        nullable=False,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    biz_line: Mapped[BizLine] = relationship(back_populates="grants")
