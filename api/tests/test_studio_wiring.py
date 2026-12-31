"""A14 wiring 编排测试：bind/prototype/document/propose 与内置原型生成。"""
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
from app.studio.wiring import build_studio_execute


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
    """BuiltinPrototypeGenerator 协议替身：可编程的生成结果。"""

    def __init__(self, *, fail=False):
        self.fail = fail
        self.calls = []

    def generate(
        self,
        brief,
        *,
        facts=None,
        pending=None,
        previous_html=None,
        knowledge_snippets=None,
        on_progress=None,
        is_canceled=None,
    ):
        self.calls.append((brief, previous_html))
        if self.fail:
            raise RuntimeError("upstream gone")
        if on_progress:
            on_progress("running", "正在生成交互原型")
        return (b"<html><body>proto v1</body></html>", "index.html", {"engine": "builtin"})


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


def test_upstream_failure_fails_job_with_structured_code():
    factory = setup_db()
    broken = FakeDesign(fail=True)
    plan = {"intent": "create", "scope": "visual", "steps": ["bind", "prototype"], "changes": []}
    submit(factory, "帮我画原型")
    run_worker(factory, make_execute(factory, broken), plan)

    with factory() as db:
        job = db.scalar(select(StudioJob))
        assert job.status == "failed"
        assert job.error_code


def test_clean_need_title_prefers_confirmed_rule_over_colloquial_command():
    """口语长指令不应整句照搬为需求名（真机回归：80 字口语入了列表标题）。"""
    from app.studio.wiring import _clean_need_title

    confirmed = [
        {"text": "会员定级依据由总资产调整为净资产"},
        {"text": "存量客户保持原等级不变，新客户按净资产定级"},
    ]
    raw = ("好，先按这个方向做。你直接帮我画一个会员定级规则配置页面的原型，"
           "给运营人员在后台配置定级规则用，要能配置定级依据、适用客户范围、"
           "各等级的净资产门槛，并支持规则试算。")
    title = _clean_need_title(raw, confirmed)
    # 不照搬口语指令，不出现"帮我画"等命令字样
    assert "帮我" not in title
    assert "画" not in title
    assert "净资产" in title
    assert len(title) <= 80


def test_clean_need_title_keeps_short_clean_command_text():
    """短且干净的指令文本仍可直接作为标题。"""
    from app.studio.wiring import _clean_need_title

    assert _clean_need_title("积分兑换流程优化，帮我画个原型", []) == "积分兑换流程优化"
    assert _clean_need_title("客户批量分组", [{"text": "无关规则"}]) == "客户批量分组"
