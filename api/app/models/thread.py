from __future__ import annotations

import enum
import uuid
from datetime import datetime
from typing import List, Optional

from sqlalchemy import JSON, DateTime, Enum, ForeignKey, Index, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy.types import Uuid

from app.db import Base


def _str_enum(enum_cls: type[enum.Enum], name: str) -> Enum:
    return Enum(
        enum_cls,
        name=name,
        native_enum=False,
        values_callable=lambda cls: [item.value for item in cls],
    )


class ThreadMode(str, enum.Enum):
    solo = "solo"


class ThreadStatus(str, enum.Enum):
    open = "open"
    done = "done"


class ThreadMessageRole(str, enum.Enum):
    system = "system"
    user = "user"
    assistant = "assistant"
    delta = "delta"


class Thread(Base):
    __tablename__ = "threads"

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    title: Mapped[str] = mapped_column(String(256), nullable=False, default="新对话")
    mode: Mapped[ThreadMode] = mapped_column(
        _str_enum(ThreadMode, "thread_mode"),
        nullable=False,
        default=ThreadMode.solo,
    )
    status: Mapped[ThreadStatus] = mapped_column(
        _str_enum(ThreadStatus, "thread_status"),
        nullable=False,
        default=ThreadStatus.open,
    )
    need_id: Mapped[Optional[str]] = mapped_column(
        String(64),
        ForeignKey("needs.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    picked: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )

    messages: Mapped[List["ThreadMessage"]] = relationship(
        back_populates="thread",
        cascade="all, delete-orphan",
        order_by="ThreadMessage.created_at, ThreadMessage.id",
    )


class ThreadMessage(Base):
    __tablename__ = "thread_messages"
    __table_args__ = (
        Index("ix_thread_messages_thread_created", "thread_id", "created_at"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    thread_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("threads.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    role: Mapped[ThreadMessageRole] = mapped_column(
        _str_enum(ThreadMessageRole, "thread_message_role"),
        nullable=False,
    )
    content: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    thread: Mapped["Thread"] = relationship(back_populates="messages")