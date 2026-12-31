"""Internal worker ports. External JSON retains camelCase aliases."""
from typing import Any, Literal, Optional, Protocol
from uuid import UUID
from pydantic import Field, model_validator
from . import ArtifactRef, Citation, Contract, Gap, Heads, Message
class Principal(Contract):
    actor_id: str
    allowed_biz_line_ids: frozenset[UUID] = frozenset()
    mode: Literal['authenticated','development'] = 'authenticated'
class Fact(Contract):
    text: str
    source_message_id: UUID
    certainty: Literal['confirmed','assumption','pending','rejected']
class Context(Contract):
    thread_id: UUID
    need_id: Optional[str] = None
    revision: int = 0
    through_message_id: UUID
    biz_code: Optional[str] = None
    facts: list[Fact] = Field(default_factory=list)
    pending: list[str] = Field(default_factory=list)
    rejected: list[str] = Field(default_factory=list)
    citations: list[Citation] = Field(default_factory=list)
    recent_messages: list[Message] = Field(default_factory=list)
    selected_ref: Optional[ArtifactRef] = None
    heads: Heads = Field(default_factory=Heads)
class Binding(Contract):
    project_id: str
    conversation_id: str
class DesignRequest(Contract):
    job_id: UUID
    step_id: str
    attempt: int = Field(ge=1)
    request_id: UUID
    need_id: str
    snapshot_id: UUID
    brief: str
    constraints: list[str] = Field(default_factory=list)
    change_text: str = ''
    base_artifact_id: Optional[UUID] = None
    binding: Optional[Binding] = None
class InteractionSpec(Contract):
    pages: list[dict[str,Any]] = Field(default_factory=list)
    business_rules: list[str] = Field(default_factory=list)
    assumptions: list[str] = Field(default_factory=list)
class DesignOutput(Contract):
    html_bytes: bytes
    entry: str
    content_digest: str
    manifest: dict[str,Any]
    summary: str
    interaction_spec: InteractionSpec
    run_id: str
    binding: Binding
class SpecRequest(Contract):
    snapshot_id: UUID
    facts: list[Fact]
    pending: list[str] = Field(default_factory=list)
    rejected: list[str] = Field(default_factory=list)
    source_proto_id: Optional[UUID] = None
    interaction_spec: Optional[InteractionSpec] = None
    previous_markdown: Optional[str] = None
    change_set: list[dict[str,Any]] = Field(default_factory=list)
    manual_sections: list[str] = Field(default_factory=list)
class SpecOutput(Contract):
    markdown: str
    gaps: list[Gap]
    used_refs: list[str]
    change_summary: str
class Change(Contract):
    action: Literal['add','update','remove']
    fact: str
    source_message_id: UUID
    certainty: Literal['confirmed','assumption','pending','rejected']
class Plan(Contract):
    intent: Literal['discuss','clarify','record','create','revise','review_request','withdraw_proposal']
    scope: Literal['visual','business','document','none']
    changes: list[Change] = Field(default_factory=list)
    steps: list[Literal['discuss','bind','prototype','document','propose','withdraw_proposal']] = Field(default_factory=list,max_length=6)
    question: Optional[str] = None
    reason: str
    source_message_ids: list[UUID] = Field(default_factory=list)
    @model_validator(mode='after')
    def distinct_steps(self):
        if len(self.steps)!=len(set(self.steps)):
            raise ValueError('plan steps must be unique')
        return self
class RunObserver(Protocol):
    def on_accepted(self,run_id:str,conversation_id:str,assistant_message_id:Optional[str]=None)->None: ...
    def on_progress(self,cursor:str,phase:str,label:str)->None: ...
    def is_cancellation_requested(self)->bool: ...
class DesignPort(Protocol):
    def design(self,request:DesignRequest,observer:RunObserver)->DesignOutput: ...
class SpecPort(Protocol):
    def draft(self,request:SpecRequest)->SpecOutput: ...
class Planner(Protocol):
    def plan_turn(self,context:Context,command:Any)->Plan: ...
