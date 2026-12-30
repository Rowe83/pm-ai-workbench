from __future__ import annotations

import enum
from datetime import datetime
from typing import Any, Optional

from sqlalchemy import Boolean, DateTime, Enum, Float, ForeignKey, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column
from sqlalchemy.types import JSON

from app.db import Base


def _str_enum(enum_cls: type[enum.Enum], name: str) -> Enum:
    return Enum(
        enum_cls,
        name=name,
        native_enum=False,
        values_callable=lambda cls: [item.value for item in cls],
    )


class SpaceSnapshotStatus(str, enum.Enum):
    syncing = "syncing"
    draft = "draft"
    published = "published"
    failed = "failed"


class SpaceGraphNodeKind(str, enum.Enum):
    biz_object = "biz_object"
    process_step = "process_step"
    rule = "rule"


class SpaceRepoReadStatus(str, enum.Enum):
    ok = "ok"
    no_access = "no_access"
    not_found = "not_found"
    master_missing = "master_missing"


class SpaceProject(Base):
    __tablename__ = "space_projects"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    name: Mapped[str] = mapped_column(String(256), nullable=False)
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="intake")
    current_snapshot_id: Mapped[Optional[str]] = mapped_column(
        String(64),
        ForeignKey(
            "space_snapshots.id",
            ondelete="SET NULL",
            use_alter=True,
            name="fk_space_projects_current_snapshot_id",
        ),
        nullable=True,
        index=True,
    )
    published_snapshot_id: Mapped[Optional[str]] = mapped_column(
        String(64),
        ForeignKey(
            "space_snapshots.id",
            ondelete="SET NULL",
            use_alter=True,
            name="fk_space_projects_published_snapshot_id",
        ),
        nullable=True,
        index=True,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )


class SpaceRepo(Base):
    __tablename__ = "space_repos"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    project_id: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("space_projects.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    gitlab_path: Mapped[str] = mapped_column(String(512), nullable=False)
    default_branch: Mapped[str] = mapped_column(
        String(128), nullable=False, default="master"
    )
    master_sha: Mapped[str] = mapped_column(String(64), nullable=False, default="")
    read_status: Mapped[SpaceRepoReadStatus] = mapped_column(
        _str_enum(SpaceRepoReadStatus, "space_repo_read_status"),
        nullable=False,
        default=SpaceRepoReadStatus.ok,
    )
    breakpoint_reason: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )


class SpaceSnapshot(Base):
    __tablename__ = "space_snapshots"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    project_id: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("space_projects.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    status: Mapped[SpaceSnapshotStatus] = mapped_column(
        _str_enum(SpaceSnapshotStatus, "space_snapshot_status"),
        nullable=False,
        default=SpaceSnapshotStatus.syncing,
    )
    repo_shas: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False, default=dict)
    repo_commits: Mapped[dict[str, Any]] = mapped_column(
        JSON, nullable=False, default=dict
    )
    error_detail: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )


class SpaceFile(Base):
    __tablename__ = "space_files"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    snapshot_id: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("space_snapshots.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    repo_id: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("space_repos.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    path: Mapped[str] = mapped_column(String(1024), nullable=False)
    excerpt: Mapped[str] = mapped_column(Text, nullable=False, default="")
    truncated: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)


class SpaceGraphNode(Base):
    __tablename__ = "space_graph_nodes"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    snapshot_id: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("space_snapshots.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    kind: Mapped[SpaceGraphNodeKind] = mapped_column(
        _str_enum(SpaceGraphNodeKind, "space_graph_node_kind"),
        nullable=False,
    )
    name: Mapped[str] = mapped_column(String(256), nullable=False)
    fact: Mapped[str] = mapped_column(Text, nullable=False, default="")
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="")
    layout_x: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    layout_y: Mapped[Optional[float]] = mapped_column(Float, nullable=True)


class SpaceGraphEdge(Base):
    __tablename__ = "space_graph_edges"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    snapshot_id: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("space_snapshots.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    from_node_id: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("space_graph_nodes.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    to_node_id: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("space_graph_nodes.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    label: Mapped[str] = mapped_column(String(256), nullable=False, default="")


class SpaceEvidence(Base):
    __tablename__ = "space_evidence"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    snapshot_id: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("space_snapshots.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    node_id: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("space_graph_nodes.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    repo_id: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("space_repos.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    path: Mapped[str] = mapped_column(String(1024), nullable=False)
    excerpt: Mapped[str] = mapped_column(Text, nullable=False, default="")


class SpaceAsk(Base):
    __tablename__ = "space_asks"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    project_id: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("space_projects.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    snapshot_id: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("space_snapshots.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    question: Mapped[str] = mapped_column(Text, nullable=False)
    conclusion: Mapped[str] = mapped_column(Text, nullable=False, default="")
    scope: Mapped[str] = mapped_column(Text, nullable=False, default="")
    cites: Mapped[list[Any]] = mapped_column(JSON, nullable=False, default=list)
    gaps: Mapped[list[Any]] = mapped_column(JSON, nullable=False, default=list)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )
