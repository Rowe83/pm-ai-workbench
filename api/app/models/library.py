from __future__ import annotations

import enum
import uuid
from datetime import datetime
from typing import Optional

from sqlalchemy import (
    JSON,
    Boolean,
    DateTime,
    Enum,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
    func,
)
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


class ItemScope(str, enum.Enum):
    biz = "biz"
    public = "public"


class PublicSpace(str, enum.Enum):
    design = "design"
    need = "need"
    general = "general"


class ItemType(str, enum.Enum):
    clause = "clause"
    metric = "metric"
    comp = "comp"
    user = "user"
    decision = "decision"


class SourceKind(str, enum.Enum):
    feishu = "feishu"
    upload = "upload"
    web = "web"
    system = "system"


class SensitivityLevel(str, enum.Enum):
    L1 = "L1"
    L2 = "L2"
    L3 = "L3"
    L4 = "L4"


class ItemStatus(str, enum.Enum):
    draft = "draft"
    published = "published"
    archived = "archived"


class ConsumerType(str, enum.Enum):
    thread = "thread"
    decision = "decision"
    doc_clause = "doc_clause"
    need = "need"


class IndexStatus(str, enum.Enum):
    pending = "pending"
    indexing = "indexing"
    ready = "ready"
    failed = "failed"


class RetrievalMode(str, enum.Enum):
    keyword = "keyword"
    paste = "paste"
    vector = "vector"
    hybrid = "hybrid"


class LibraryItem(Base):
    __tablename__ = "library_items"

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    biz_line_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("biz_lines.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    scope: Mapped[ItemScope] = mapped_column(
        _str_enum(ItemScope, "item_scope"), nullable=False, default=ItemScope.biz
    )
    public_space: Mapped[Optional[PublicSpace]] = mapped_column(
        _str_enum(PublicSpace, "public_space"), nullable=True
    )
    type: Mapped[ItemType] = mapped_column(
        _str_enum(ItemType, "item_type"), nullable=False, index=True
    )
    title: Mapped[str] = mapped_column(String(256), nullable=False)
    source_kind: Mapped[SourceKind] = mapped_column(
        _str_enum(SourceKind, "source_kind"), nullable=False
    )
    source_uri: Mapped[Optional[str]] = mapped_column(String(1024), nullable=True)
    level: Mapped[SensitivityLevel] = mapped_column(
        _str_enum(SensitivityLevel, "sensitivity_level"),
        nullable=False,
        default=SensitivityLevel.L2,
    )
    status: Mapped[ItemStatus] = mapped_column(
        _str_enum(ItemStatus, "item_status"),
        nullable=False,
        default=ItemStatus.published,
        index=True,
    )
    snippet: Mapped[str] = mapped_column(Text, nullable=False, default="")
    keywords: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    body_text: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    body_ref: Mapped[Optional[str]] = mapped_column(String(512), nullable=True)
    stale: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    stale_note: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    index_status: Mapped[IndexStatus] = mapped_column(
        _str_enum(IndexStatus, "index_status"),
        nullable=False,
        default=IndexStatus.pending,
    )
    index_error: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    indexed_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    source_updated_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    ref_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    created_by: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )

    citations: Mapped[list[Citation]] = relationship(
        back_populates="library_item", cascade="all, delete-orphan"
    )
    chunks: Mapped[list[LibraryChunk]] = relationship(
        back_populates="library_item", cascade="all, delete-orphan"
    )


class LibraryChunk(Base):
    __tablename__ = "library_chunks"
    __table_args__ = (
        UniqueConstraint(
            "library_item_id", "chunk_index", name="uq_library_chunk_item_index"
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    library_item_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("library_items.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    chunk_index: Mapped[int] = mapped_column(Integer, nullable=False)
    content: Mapped[str] = mapped_column(Text, nullable=False)
    token_estimate: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    metadata_: Mapped[dict] = mapped_column("metadata", JSON, nullable=False, default=dict)
    embedding: Mapped[list] = mapped_column(JSON, nullable=False, default=list)

    library_item: Mapped[LibraryItem] = relationship(back_populates="chunks")


class Citation(Base):
    __tablename__ = "citations"

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    library_item_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("library_items.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    consumer_type: Mapped[ConsumerType] = mapped_column(
        _str_enum(ConsumerType, "consumer_type"), nullable=False
    )
    consumer_id: Mapped[str] = mapped_column(String(128), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    library_item: Mapped[LibraryItem] = relationship(back_populates="citations")


class RetrievalLog(Base):
    __tablename__ = "retrieval_logs"

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    actor_user_id: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    query: Mapped[str] = mapped_column(Text, nullable=False)
    need_id: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    thread_id: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    biz_line_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        Uuid(as_uuid=True), nullable=True
    )
    effective_corpus_desc: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    hit_ids: Mapped[Optional[list]] = mapped_column(JSON, nullable=True)
    mode: Mapped[RetrievalMode] = mapped_column(
        _str_enum(RetrievalMode, "retrieval_mode"),
        nullable=False,
        default=RetrievalMode.keyword,
    )
