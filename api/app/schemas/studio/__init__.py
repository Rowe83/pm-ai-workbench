"""Studio v1 transport contracts. Nullable optional fields serialize as null."""
from datetime import datetime
from typing import Any, Generic, Literal, Optional, TypeVar
from uuid import UUID
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator
from pydantic.alias_generators import to_camel
Kind = Literal['prototype','document']
JobStatus = Literal['queued','running','canceling','reconciling','succeeded','failed','partial','needs_input','canceled']
Stage = Literal['draft','review','developing','testing','released','unknown']
class Contract(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel,populate_by_name=True,extra='forbid')
class ViewRef(Contract):
    kind: Kind
    artifact_id: UUID
class Command(Contract):
    command_id: UUID
    create: bool = False
    text: str = Field(min_length=1,max_length=8000)
    biz_code: Optional[str] = None
    expected_revision: int = Field(ge=0)
    view: Optional[ViewRef] = None
    chunk_ids: list[UUID] = Field(default_factory=list)
    queue_policy: Literal['reject','afterActive'] = 'reject'
    @field_validator('text',mode='before')
    @classmethod
    def trim(cls,v): return v.strip() if isinstance(v,str) else v
class WithdrawProposal(Contract):
    command_id: UUID
    action: Literal['withdraw_proposal']
    proposal_id: UUID
    expected_revision: int = Field(ge=0)
class CancelRequest(Contract):
    expected_attempt: int = Field(ge=1)
class RetryRequest(CancelRequest):
    step_id: str
class ResumeRequest(Contract):
    preferred_thread_id: Optional[UUID] = None
class ResumeResult(Contract):
    thread_id: UUID
    message_id: Optional[UUID] = None
    artifact_id: Optional[UUID] = None
class Gap(Contract):
    code: str
    message: str
    blocking: bool = False
class ArtifactRef(Contract):
    artifact_id: UUID
    need_id: str = Field(min_length=1,max_length=64)
    kind: Kind
    version: int = Field(ge=1)
    parent_id: Optional[UUID] = None
    source_proto_id: Optional[UUID] = None
    snapshot_id: UUID
    origin: Literal['od','generated','manual','legacy']
    created_at: datetime
    created_by: str
    stale_reasons: list[str] = Field(default_factory=list)
class ArtifactDetail(ArtifactRef):
    markdown: Optional[str] = None
    gaps: list[Gap] = Field(default_factory=list)
    entry: Optional[str] = None
    byte_length: Optional[int] = Field(default=None,ge=0)
    preview_available: bool = False
class Heads(Contract):
    prototype: Optional[ArtifactRef] = None
    document: Optional[ArtifactRef] = None
class Receipt(Contract):
    job_id: UUID
    thread_id: UUID
    message_id: UUID
    need_id: Optional[str] = None
    attempt: int = Field(ge=1)
    status: JobStatus
    latest_seq: int = Field(ge=0)
class StepView(Contract):
    step_id: str
    kind: str
    status: JobStatus
    attempt: int = Field(ge=1)
    artifact_id: Optional[UUID] = None
    error_code: Optional[str] = None
class JobView(Receipt):
    step_id: Optional[str] = None
    steps: list[StepView] = Field(default_factory=list)
    results: list[ArtifactRef] = Field(default_factory=list)
    revision: int = Field(ge=0)
    retryable: bool = False
    error_code: Optional[str] = None
    partial_text: str = ''
    predecessor_job_id: Optional[UUID] = None
class ReviewRef(Contract):
    review_id: UUID
    number: int = Field(ge=1)
    snapshot_id: UUID
    proto_id: Optional[UUID] = None
    doc_id: Optional[UUID] = None
    confirmed_by: str
    confirmed_at: datetime
class Proposal(Contract):
    proposal_id: UUID
    proto_id: Optional[UUID] = None
    doc_id: Optional[UUID] = None
    expires_at: datetime
    gaps: list[Gap] = Field(default_factory=list)
class Citation(Contract):
    chunk_id: UUID
    title: str
    excerpt: str
    revision: Optional[str] = None
class Message(Contract):
    id: UUID
    role: Literal['system','user','assistant','delta']
    content: str
    created_at: datetime
    artifact_refs: list[ArtifactRef] = Field(default_factory=list)
    citations: list[Citation] = Field(default_factory=list)
    job_id: Optional[UUID] = None
class ThreadSummary(Contract):
    thread_id: UUID
    title: str
    need_id: Optional[str] = None
    updated_at: datetime
class ThreadView(Contract):
    thread_id: UUID
    title: str
    need_id: Optional[str] = None
    biz_code: Optional[str] = None
    revision: int = Field(ge=0)
    messages: list[Message] = Field(default_factory=list)
    next_cursor: Optional[str] = None
    active_jobs: list[JobView] = Field(default_factory=list)
    heads: Heads = Field(default_factory=Heads)
    review: Optional[ReviewRef] = None
    proposal: Optional[Proposal] = None
class History(Contract):
    id: UUID
    recorded_at: datetime
    actor: str
    action: str
    reason: str
    before_refs: list[UUID] = Field(default_factory=list)
    after_refs: list[UUID] = Field(default_factory=list)
    thread_id: Optional[UUID] = None
    message_id: Optional[UUID] = None
class NeedRow(Contract):
    need_id: str
    name: str
    biz_code: Optional[str] = None
    biz_name: Optional[str] = None
    owner_name: str
    stage: Stage
    stage_source: str
    updated_at: datetime
    has_new_draft: bool = False
class ExternalLink(Contract):
    type: Literal['prototype','document','lanhu','gitlab']
    title: str
    url: str
    source: str
    synced_at: Optional[datetime] = None
class NeedDetail(NeedRow):
    revision: int = Field(ge=0)
    overview: str
    rules: list[str] = Field(default_factory=list)
    pending: list[str] = Field(default_factory=list)
    next_action: Optional[str] = None
    blockers: list[str] = Field(default_factory=list)
    heads: Heads = Field(default_factory=Heads)
    review: Optional[ReviewRef] = None
    display_refs: list[ArtifactRef] = Field(default_factory=list)
    links: list[ExternalLink] = Field(default_factory=list)
    history: list[History] = Field(default_factory=list)
    resume_allowed: bool = False
class SaveDocument(Contract):
    thread_id: UUID
    base_doc_id: UUID
    expected_revision: int = Field(ge=0)
    markdown: str = Field(min_length=1,max_length=1048576)
    fork: bool = False
class ConfirmReview(Contract):
    thread_id: UUID
    proposal_id: UUID
    expected_revision: int = Field(ge=0)
    proto_id: Optional[UUID] = None
    doc_id: Optional[UUID] = None
    visual_equivalence_reason: Optional[str] = None
class ReviewResult(Contract):
    review: ReviewRef
    revision: int = Field(ge=0)
class BizLine(Contract):
    code: str
    name: str
class Capabilities(Contract):
    studio: bool
    discussion: bool
    prototype: bool
    document: bool
    review: bool
    reason_codes: list[str] = Field(default_factory=list)
    biz_lines: list[BizLine] = Field(default_factory=list)
class ErrorDetail(Contract):
    code: str
    message: str
    retryable: bool
    trace_id: str
    current_revision: Optional[int] = None
    job_id: Optional[UUID] = None
class ErrorResponse(Contract):
    detail: ErrorDetail
T=TypeVar('T')
class Page(Contract,Generic[T]):
    items: list[T]
    next_cursor: Optional[str] = None
class StatusPayload(Contract):
    status: JobStatus
class DeltaPayload(Contract):
    message_id: UUID
    offset: int = Field(ge=0)
    text: str
class BoundPayload(Contract):
    need_id: str
    title: str
class ProgressPayload(Contract):
    kind: str
    phase: str
    label: str
class ReadyPayload(Contract):
    artifact_id: UUID
    kind: Kind
    version: int = Field(ge=1)
class FinishedPayload(Contract):
    status: JobStatus
    message_id: UUID
    result_ids: list[UUID]
    error_code: Optional[str]
    retryable: bool
EVENT_PAYLOADS={'job.queued':StatusPayload,'job.started':StatusPayload,'assistant.delta':DeltaPayload,'need.bound':BoundPayload,'step.started':ProgressPayload,'step.progress':ProgressPayload,'artifact.ready':ReadyPayload,'review.proposed':Proposal,'job.finished':FinishedPayload}
class StudioEvent(Contract):
    model_config = ConfigDict(alias_generator=to_camel,populate_by_name=True,extra='ignore')
    schema_version: Literal[1] = Field(default=1,alias='schema')
    job_id: UUID
    seq: int = Field(ge=1)
    attempt: int = Field(ge=1)
    step_id: Optional[str] = None
    thread_id: UUID
    need_id: Optional[str] = None
    revision: int = Field(ge=0)
    type: Literal['job.queued','job.started','assistant.delta','need.bound','step.started','step.progress','artifact.ready','review.proposed','job.finished']
    payload: dict[str,Any]
    @model_validator(mode='after')
    def validate_payload(self):
        # Forward-compatible payload fields do not disable validation of required fields.
        model=EVENT_PAYLOADS[self.type]
        known={f.alias or name for name,f in model.model_fields.items()}
        model.model_validate({k:v for k,v in self.payload.items() if k in known})
        return self
