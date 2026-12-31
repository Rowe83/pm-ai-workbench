"""Studio persistence. All UUID identifiers use SQLAlchemy's portable Uuid."""
from datetime import datetime, timezone
import uuid
from sqlalchemy import (Boolean, DateTime, ForeignKey, Index, Integer, JSON, LargeBinary,
                        String, Text, UniqueConstraint, Uuid)
from sqlalchemy.orm import Mapped, mapped_column
from app.db import Base


def now():
    return datetime.now(timezone.utc)


class Identity:
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class StudioThreadScope(Base):
    __tablename__ = 'studio_thread_scope'
    thread_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey('threads.id', ondelete='RESTRICT'), primary_key=True)
    owner_id: Mapped[str] = mapped_column(String(64), index=True)
    biz_line_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey('biz_lines.id'))
    last_artifact_id: Mapped[uuid.UUID | None] = mapped_column(Uuid)
    last_seen_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class StudioNeedState(Base):
    __tablename__ = 'studio_need_state'
    need_id: Mapped[str] = mapped_column(String(64), ForeignKey('needs.id', ondelete='RESTRICT'), primary_key=True)
    revision: Mapped[int] = mapped_column(Integer, default=0)
    stage: Mapped[str] = mapped_column(String(24), default='draft')
    stage_source: Mapped[str] = mapped_column(String(64), default='local')
    current_snapshot_id: Mapped[uuid.UUID | None] = mapped_column(Uuid)
    proto_head_id: Mapped[uuid.UUID | None] = mapped_column(Uuid)
    doc_head_id: Mapped[uuid.UUID | None] = mapped_column(Uuid)
    review_id: Mapped[uuid.UUID | None] = mapped_column(Uuid)
    active_job_id: Mapped[uuid.UUID | None] = mapped_column(Uuid)
    last_activity_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    __table_args__ = (Index('ix_studio_need_stage_activity', 'stage', 'last_activity_at', 'need_id'),)


class StudioReceipt(Identity, Base):
    __tablename__ = 'studio_receipts'
    actor_id: Mapped[str] = mapped_column(String(64))
    key: Mapped[str] = mapped_column(String(64))
    operation: Mapped[str] = mapped_column(String(64))
    request_fingerprint: Mapped[str] = mapped_column(String(64))
    response: Mapped[dict] = mapped_column(JSON)
    resource_id: Mapped[str | None] = mapped_column(String(64))
    __table_args__ = (UniqueConstraint('actor_id', 'key'),)


class StudioJob(Identity, Base):
    __tablename__ = 'studio_jobs'
    thread_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey('threads.id', ondelete='RESTRICT'), index=True)
    need_id: Mapped[str | None] = mapped_column(String(64), ForeignKey('needs.id', ondelete='RESTRICT'), index=True)
    actor_id: Mapped[str] = mapped_column(String(64))
    user_message_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey('thread_messages.id'), unique=True)
    assistant_message_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey('thread_messages.id'))
    status: Mapped[str] = mapped_column(String(24), default='queued')
    attempt: Mapped[int] = mapped_column(Integer, default=1)
    input: Mapped[dict] = mapped_column(JSON, default=dict)
    plan: Mapped[dict] = mapped_column(JSON, default=dict)
    base_revision: Mapped[int] = mapped_column(Integer, default=0)
    predecessor_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey('studio_jobs.id'))
    lease_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    lease_token: Mapped[str | None] = mapped_column(String(64))
    cancel_requested: Mapped[bool] = mapped_column(Boolean, default=False)
    latest_seq: Mapped[int] = mapped_column(Integer, default=0)
    partial_text: Mapped[str] = mapped_column(Text, default='')
    error_code: Mapped[str | None] = mapped_column(String(64))
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now, onupdate=now)
    __table_args__ = (Index('ix_studio_job_claim', 'status', 'lease_until', 'created_at'),)


class StudioStep(Identity, Base):
    __tablename__ = 'studio_steps'
    job_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey('studio_jobs.id', ondelete='RESTRICT'))
    step_key: Mapped[str] = mapped_column(String(64))
    attempt: Mapped[int] = mapped_column(Integer, default=1)
    kind: Mapped[str] = mapped_column(String(32))
    status: Mapped[str] = mapped_column(String(24), default='queued')
    request_id: Mapped[str] = mapped_column(String(128), unique=True)
    upstream_run_id: Mapped[str | None] = mapped_column(String(128), index=True)
    upstream_cursor: Mapped[str | None] = mapped_column(String(128))
    od_project_id: Mapped[str | None] = mapped_column(String(128))
    od_conversation_id: Mapped[str | None] = mapped_column(String(128))
    output_id: Mapped[uuid.UUID | None] = mapped_column(Uuid)
    error_code: Mapped[str | None] = mapped_column(String(64))
    __table_args__ = (UniqueConstraint('job_id', 'step_key', 'attempt'),)


class StudioEvent(Base):
    __tablename__ = 'studio_events'
    job_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey('studio_jobs.id', ondelete='RESTRICT'), primary_key=True)
    seq: Mapped[int] = mapped_column(Integer, primary_key=True)
    attempt: Mapped[int] = mapped_column(Integer)
    type: Mapped[str] = mapped_column(String(64))
    payload: Mapped[dict] = mapped_column(JSON)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class StudioSnapshot(Identity, Base):
    __tablename__ = 'studio_snapshots'
    need_id: Mapped[str] = mapped_column(String(64), ForeignKey('needs.id', ondelete='RESTRICT'), index=True)
    source_thread_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey('threads.id'))
    source_message_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey('thread_messages.id'))
    decision_revision: Mapped[int] = mapped_column(Integer, default=0)
    facts: Mapped[list] = mapped_column(JSON, default=list)
    pending: Mapped[list] = mapped_column(JSON, default=list)
    rejected: Mapped[list] = mapped_column(JSON, default=list)
    references: Mapped[list] = mapped_column(JSON, default=list)
    summary: Mapped[str] = mapped_column(Text, default='')
    base_artifact_ids: Mapped[list] = mapped_column(JSON, default=list)
    policy_version: Mapped[str] = mapped_column(String(32), default='1')


class StudioArtifact(Identity, Base):
    __tablename__ = 'studio_artifacts'
    need_id: Mapped[str] = mapped_column(String(64), ForeignKey('needs.id', ondelete='RESTRICT'), index=True)
    kind: Mapped[str] = mapped_column(String(24))
    version: Mapped[int] = mapped_column(Integer)
    parent_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey('studio_artifacts.id'))
    source_proto_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey('studio_artifacts.id'))
    snapshot_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey('studio_snapshots.id', ondelete='RESTRICT'))
    job_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey('studio_jobs.id'))
    step_key: Mapped[str | None] = mapped_column(String(64))
    message_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey('thread_messages.id'))
    origin: Mapped[str] = mapped_column(String(24), default='generated')
    created_by: Mapped[str] = mapped_column(String(64))
    markdown: Mapped[str | None] = mapped_column(Text)
    html_bytes: Mapped[bytes | None] = mapped_column(LargeBinary, deferred=True)
    manifest: Mapped[dict] = mapped_column(JSON, default=dict)
    gaps: Mapped[list] = mapped_column(JSON, default=list)
    summary: Mapped[str] = mapped_column(Text, default='')
    byte_length: Mapped[int] = mapped_column(Integer, default=0)
    content_digest: Mapped[str] = mapped_column(String(64))
    legacy_key: Mapped[str | None] = mapped_column(String(256), unique=True)
    __table_args__ = (UniqueConstraint('need_id', 'kind', 'version'), UniqueConstraint('job_id', 'step_key'))


class StudioProposal(Identity, Base):
    __tablename__ = 'studio_proposals'
    need_id: Mapped[str] = mapped_column(String(64), ForeignKey('needs.id', ondelete='RESTRICT'))
    actor_id: Mapped[str] = mapped_column(String(64))
    thread_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey('threads.id'))
    snapshot_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey('studio_snapshots.id'))
    proto_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey('studio_artifacts.id'))
    doc_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey('studio_artifacts.id'))
    base_revision: Mapped[int] = mapped_column(Integer)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    consumed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class StudioReview(Identity, Base):
    __tablename__ = 'studio_reviews'
    need_id: Mapped[str] = mapped_column(String(64), ForeignKey('needs.id', ondelete='RESTRICT'))
    number: Mapped[int] = mapped_column(Integer)
    proposal_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey('studio_proposals.id'), unique=True)
    snapshot_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey('studio_snapshots.id'))
    proto_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey('studio_artifacts.id'))
    doc_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey('studio_artifacts.id'))
    confirmed_by: Mapped[str] = mapped_column(String(64))
    confirmed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    __table_args__ = (UniqueConstraint('need_id', 'number'),)


class StudioHistory(Identity, Base):
    __tablename__ = 'studio_history'
    need_id: Mapped[str] = mapped_column(String(64), ForeignKey('needs.id', ondelete='RESTRICT'))
    actor_id: Mapped[str] = mapped_column(String(64))
    action: Mapped[str] = mapped_column(String(64))
    reason: Mapped[str] = mapped_column(Text, default='')
    thread_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey('threads.id'))
    message_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey('thread_messages.id'))
    job_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey('studio_jobs.id'))
    before_refs: Mapped[list] = mapped_column(JSON, default=list)
    after_refs: Mapped[list] = mapped_column(JSON, default=list)
    recorded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    __table_args__ = (Index('ix_studio_history_order', 'need_id', 'recorded_at', 'id'),)
