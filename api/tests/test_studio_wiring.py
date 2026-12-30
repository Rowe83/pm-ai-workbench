"""A14 wiring 编排测试：bind/prototype/document/propose 与 OD 轮询取消。"""
import uuid
import pytest
from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker
from app.db import Base
import app.models  # noqa: F401
from app.models.studio import StudioArtifact, StudioJob, StudioProposal, StudioSnapshot
from app.studio.access.policy import Principal
from app.studio.execution.service import submit_command
from app.schemas.studio import Command
from app.schemas.studio.ports import SpecOutput
from app.studio.store import StudioStore
from app.studio.wiring import build_studio_execute, poll_run


class Gateway:
    def chat(self, messages, **kw):
        return {"choices": [{"message": {"content": "讨论结果"}}]}


class FakeSpec:
    def __init__(self):
        self.requests = []

    def draft(self, request):
        self.requests.append(request)
        return SpecOutput(
            markdown="# 需求规格说明书\n\n背景：按净资产定级。",
            gaps=[],
            used_refs=[str(f.source_message_id) for f in request.facts],
            change_summary="生成规格",
        )


class FakeDesign:
    """OpenDesignRunAdapter 协议替身：可编程的运行结果。"""

    def __init__(self, *, status="succeeded", break_stream=False):
        self.run_status = status
        self.break_stream = break_stream
        self.started = []
        self.cancelled = []
        self.exported = []

    def start(self, binding, request_id, message, agent, model, provider=None):
        self.started.append((binding, request_id, message))
        return {
            "runId": f"run-{len(self.started)}",
            "conversationId": binding["conversationId"],
        }

    def status(self, run_id):
        if self.break_stream:
            raise RuntimeError("upstream gone")
        return {"status": self.run_status}

    def cancel(self, run_id):
        self.cancelled.append(run_id)
        self.run_status = "canceled"
        return {"status": "canceling"}

    def events(self, run_id, after=""):
        if self.break_stream:
            raise RuntimeError("stream broken")
        yield "1", "message", {"phase": "done"}

    def export(self, binding, run):
        self.exported.append(run["runId"])
        return (b"<html><body>proto v1</body></html>", "member.html", {"files": []})


def setup_db():
    engine = create_engine("sqlite://")
    Base.metadata.create_all(engine)
    return sessionmaker(engine)


def make_execute(factory, design, spec=None):
    return build_studio_execute(
        factory,
        Gateway(),
        design=design,
        spec=spec or FakeSpec(),
        get_binding=lambda db, need_id: {
            "projectId": "proj-1",
            "conversationId": "conv-1",
        },
    )


def submit(factory, text):
    with factory.begin() as db:
        return submit_command(
            db,
            Principal("u", frozenset()),
            uuid.uuid4(),
            Command(command_id=uuid.uuid4(), create=True, text=text, expected_revision=0),
        )


def run_worker(factory, execute, plan):
    from app.studio.execution.worker import Worker

    worker = Worker(factory, None, planner=lambda g, c, t: plan, execute=execute)
    assert worker.run_once()


def test_bind_creates_need_snapshot_and_binds_thread():
    factory = setup_db()
    plan = {
        "intent": "create",
        "scope": "business",
        "steps": ["bind"],
        "changes": [
            {
                "action": "add",
                "fact": "新增客户按净资产定级",
                "source_message_id": str(uuid.uuid4()),
                "certainty": "confirmed",
            },
            {
                "action": "add",
                "fact": "负值处理待确认",
                "source_message_id": str(uuid.uuid4()),
                "certainty": "pending",
            },
        ],
    }
    submit(factory, "把想法落成需求")
    run_worker(factory, make_execute(factory, FakeDesign()), plan)

    with factory() as db:
        job = db.scalar(select(StudioJob))
        assert job.need_id is not None and job.status == "succeeded"
        snapshot = db.scalar(
            select(StudioSnapshot).where(StudioSnapshot.need_id == job.need_id)
        )
        assert snapshot is not None
        facts = [
            f["text"] for f in snapshot.facts if f.get("certainty") == "confirmed"
        ]
        assert facts == ["新增客户按净资产定级"]
        assert snapshot.pending == ["负值处理待确认"]


def test_prototype_saves_html_artifact_and_events():
    factory = setup_db()
    plan = {"intent": "create", "scope": "visual", "steps": ["bind", "prototype"], "changes": []}
    submit(factory, "帮我画原型")
    run_worker(factory, make_execute(factory, FakeDesign()), plan)

    with factory() as db:
        job = db.scalar(select(StudioJob))
        art = db.scalar(
            select(StudioArtifact).where(
                StudioArtifact.need_id == job.need_id,
                StudioArtifact.kind == "prototype",
            )
        )
        assert art is not None
        assert art.html_bytes == b"<html><body>proto v1</body></html>"
        assert art.version == 1
        events = [e for e in StudioStore(db).events(job.id) if e.type == "artifact.ready"]
        assert events


def test_document_uses_current_proto_head_as_source():
    factory = setup_db()
    plan = {
        "intent": "create",
        "scope": "document",
        "steps": ["bind", "prototype", "document"],
        "changes": [],
    }
    submit(factory, "画原型并写规格")
    run_worker(factory, make_execute(factory, FakeDesign()), plan)

    with factory() as db:
        job = db.scalar(select(StudioJob))
        proto = db.scalar(
            select(StudioArtifact).where(
                StudioArtifact.need_id == job.need_id,
                StudioArtifact.kind == "prototype",
            )
        )
        doc = db.scalar(
            select(StudioArtifact).where(
                StudioArtifact.need_id == job.need_id,
                StudioArtifact.kind == "document",
            )
        )
        assert doc is not None
        assert doc.source_proto_id == proto.id
        assert "# 需求规格说明书" in doc.markdown


def test_propose_creates_proposal_record():
    factory = setup_db()
    plan = {"intent": "review_request", "scope": "business", "steps": ["bind", "prototype", "propose"], "changes": []}
    submit(factory, "定稿准备评审")
    run_worker(factory, make_execute(factory, FakeDesign()), plan)

    with factory() as db:
        proposal = db.scalar(select(StudioProposal))
        assert proposal is not None
        job = db.scalar(select(StudioJob))
        assert str(proposal.thread_id) == str(job.thread_id)


def test_poll_run_returns_status_and_observes_cancellation():
    design = FakeDesign()
    run = poll_run(design, "run-1", is_canceled=lambda: False, budget_s=5)
    assert run["status"] == "succeeded"

    design2 = FakeDesign(status="running")

    def request_cancel():
        return True

    with pytest.raises(Exception):
        poll_run(design2, "run-1", is_canceled=request_cancel, budget_s=5)
    assert design2.cancelled == ["run-1"]


def test_upstream_failure_fails_job_with_structured_code():
    factory = setup_db()
    broken = FakeDesign(break_stream=True)
    plan = {"intent": "create", "scope": "visual", "steps": ["bind", "prototype"], "changes": []}
    submit(factory, "帮我画原型")
    run_worker(factory, make_execute(factory, broken), plan)

    with factory() as db:
        job = db.scalar(select(StudioJob))
        assert job.status == "failed"
        assert job.error_code


def test_worker_reconciles_known_design_run_without_reposting():
    from datetime import datetime, timedelta, timezone
    from app.models.studio import StudioStep

    factory = setup_db()
    design = FakeDesign()
    plan = {"intent": "create", "scope": "visual", "steps": ["bind", "prototype"], "changes": []}
    receipt = submit(factory, "帮我画原型")
    job_id = uuid.UUID(receipt["jobId"])
    with factory.begin() as db:
        job = db.get(StudioJob, job_id)
        job.plan = plan
        job.lease_until = datetime.now(timezone.utc) - timedelta(minutes=1)
        job.status = "reconciling"
    from app.studio.wiring import _run_bind

    with factory.begin() as db:
        job = db.get(StudioJob, job_id)
        job.status = "queued"
        leased = StudioStore(db).claim_job()
        token = leased.lease_token
    _run_bind(factory, job_id, token, {}, plan)
    with factory.begin() as db:
        job = db.get(StudioJob, job_id)
        job.lease_until = datetime.now(timezone.utc) - timedelta(minutes=1)
        db.add(StudioStep(job_id=job_id, step_key="prototype", kind="design",
                          request_id="stored", upstream_run_id="run-existing", status="running"))

    run_worker(factory, make_execute(factory, design), plan)

    with factory() as db:
        assert db.get(StudioJob, job_id).status == "succeeded"
        assert db.scalar(select(StudioArtifact).where(StudioArtifact.job_id == job_id)) is not None
    assert design.started == []
    assert design.exported == ["run-existing"]
