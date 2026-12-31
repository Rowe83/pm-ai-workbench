"""A14 装配：真实 studio execute 编排与 worker 构建。

按 02 号设计文档执行：每个动作按「短事务持久化步骤意图与稳定请求号 →
释放事务 → 调外部 → 验证返回 → 短事务锁定状态并提交结果」执行。
外部端口（design/spec）由调用方注入；缺省时 fail closed。
"""
import re
import uuid

from sqlalchemy import select

from app.models.biz_line import BizLine
from app.models.need import Need
from app.models.studio import (
    StudioThreadScope,
    StudioArtifact,
    StudioHistory,
    StudioJob,
    StudioSnapshot,
    StudioStep,
)
from app.models.thread import ThreadMessage
from app.services.need_biz_lines import sync_need_biz_lines
from app.studio.review import ReviewService
from app.studio.design import inspect_html
from app.studio.store import StoreConflict, StudioStore

_TITLE_NOISE_RE = re.compile(
    r"(?:[，,、。；;\s]*(?:请|麻烦|直接)?(?:帮我|给我)?(?:画(?:个|一个|一下|出来)?|生成(?:一份|个)?|做(?:个|一个)?|输出)?(?:交互)?(?:原型|页面|需求规格说明书|规格书|需求文档|文档)[吧呢呀啊]*)+$"
)


def _clean_need_title(raw_text: str | None, confirmed: list[dict]) -> str:
    text = (raw_text or "").strip()
    cleaned = _TITLE_NOISE_RE.sub("", text).strip(" ，,、。；;：:！？!?")
    if 4 <= len(cleaned) <= 30:
        return cleaned[:80]
    # 清洗后仍是长句口语或过短：优先用已确认业务规则合成标题，
    # 避免把整段指令照搬成需求名（真机回归：80 字口语进了需求列表）。
    for item in confirmed:
        if isinstance(item, dict) and item.get("text"):
            candidate = str(item["text"]).strip()
            if len(candidate) >= 4:
                return candidate[:80]
    if len(cleaned) >= 4:
        return cleaned[:80]
    return text[:80] or "未命名需求"


class ExecutionCanceled(Exception):
    """用户请求取消；worker 主流程按 cancel_requested 落 canceled 终态。"""

    code = "UPSTREAM_CANCELED"


def _claim_step(db, job_id, step_key):
    """持久化步骤意图；request_id 稳定（重放不重复计费）。"""
    job = db.get(StudioJob, job_id)
    row = db.scalar(
        select(StudioStep).where(StudioStep.job_id == job_id, StudioStep.step_key == step_key)
        .order_by(StudioStep.attempt.desc()).limit(1)
    )
    if row and (
        row.attempt == job.attempt or row.status == "succeeded"
        or (row.upstream_run_id and row.error_code not in {"UPSTREAM_FAILED", "UPSTREAM_CANCELED", "RATE_LIMITED"})
    ):
        row.status = "running"
        return row
    row = StudioStep(
        job_id=job_id,
        step_key=step_key,
        attempt=job.attempt,
        kind={"bind": "bind", "prototype": "design", "document": "spec", "propose": "propose"}[step_key],
        status="running",
        request_id=str(uuid.uuid5(job_id, f"{step_key}:{job.attempt}")),
    )
    db.add(row)
    db.flush()
    return row


def _merge_changes(snapshot, changes, source_message_id):
    confirmed = {item["text"]: item for item in snapshot.facts} if snapshot else {}
    pending = dict.fromkeys(snapshot.pending) if snapshot else {}
    rejected = dict.fromkeys(snapshot.rejected) if snapshot else {}
    for change in changes:
        text = change["fact"]
        confirmed.pop(text, None)
        pending.pop(text, None)
        rejected.pop(text, None)
        if change["action"] == "remove":
            continue
        certainty = change["certainty"]
        if certainty == "confirmed":
            confirmed[text] = {
                "text": text,
                "source_message_id": change.get("sourceMessageId") or change.get("source_message_id") or str(source_message_id),
                "certainty": certainty,
            }
        elif certainty == "rejected":
            rejected[text] = None
        else:
            pending[text] = None
    return list(confirmed.values()), list(pending), list(rejected)


def build_studio_execute(factory, gateway, *, design, spec, settings=None):
    """构造真实 execute。design 为内置原型生成器（BuiltinPrototypeGenerator），
    spec 为 SpecificationService。"""
    if design is None or spec is None:
        raise ValueError("design/spec 端口必须注入，禁止假生成")

    def execute(job_id, token, context, plan, worker):
        steps = plan.get("steps", [])
        retry_from = context.get("retryStepId")
        if retry_from and retry_from in steps:
            steps = steps[steps.index(retry_from):]
        if settings is not None:
            if "bind" in steps and not (context.get("needId") or context.get("bizCode") or context.get("bizLineId")):
                raise StoreConflict("BIZ_LINE_REQUIRED")
            for step, enabled, code in (
                ("prototype", settings.studio_od_enabled, "OD_DISABLED"),
                ("document", settings.studio_docs_enabled, "DOCS_DISABLED"),
                ("propose", settings.studio_review_enabled, "REVIEW_DISABLED"),
            ):
                if step in steps and not enabled:
                    raise StoreConflict(code)
        notes = []
        need_id = None
        if not retry_from and "bind" not in steps and plan.get("changes") and plan.get("scope") == "business":
            _run_bind(factory, job_id, token, context, plan)
        for step_key in ("bind", "prototype", "document", "propose"):
            if step_key not in steps:
                continue
            if step_key == "bind":
                need_id = _run_bind(factory, job_id, token, context, plan)
                notes.append("已建立需求草稿。" if need_id else "已沿用当前需求。")
            elif step_key == "prototype":
                notes.append(_run_prototype(factory, design, job_id, token, context, plan))
            elif step_key == "document":
                notes.append(_run_document(factory, spec, job_id, token, context, plan))
            elif step_key == "propose":
                notes.append(_run_propose(factory, job_id, token, context))
        return "\n".join(notes)

    return execute


def _load_job(db, job_id, token, *, allow_cancel=False):
    job = db.get(StudioJob, job_id)
    StudioStore(db).require_lease(job, token)
    if job.cancel_requested and not allow_cancel:
        raise ExecutionCanceled()
    return job


def _run_bind(factory, job_id, token, context, plan):
    """创建需求（幂等）、写快照、绑定 thread；返回 need_id。"""
    with factory.begin() as db:
        job = _load_job(db, job_id, token)
        if job.need_id:
            # 已绑定：业务规则变更时刷新快照，保持版本一致。
            changes = plan.get("changes", [])
            if changes:
                store = StudioStore(db)
                state = store.ensure_state(job.need_id)
                previous = db.get(StudioSnapshot, state.current_snapshot_id)
                confirmed, pending, rejected = _merge_changes(previous, changes, job.user_message_id)
                snapshot = StudioSnapshot(
                    need_id=job.need_id,
                    source_thread_id=job.thread_id,
                    source_message_id=job.user_message_id,
                    facts=confirmed,
                    pending=pending,
                    rejected=rejected,
                    summary=(previous.summary if previous else "") or plan.get("question") or "",
                )
                db.add(snapshot)
                db.flush()
                state.current_snapshot_id = snapshot.id
                db.add(StudioHistory(need_id=job.need_id, thread_id=job.thread_id,
                    message_id=job.user_message_id, actor_id=job.actor_id,
                    action="context.updated", reason="通过对话更新业务规则"))
            return None
        user_text = db.get(ThreadMessage, job.user_message_id).content
        scope = db.get(StudioThreadScope, job.thread_id)
        line = db.scalar(select(BizLine).where(BizLine.code == context["bizCode"])) if context.get("bizCode") else None
        line_id = line.id if line else scope.biz_line_id if scope else None
        confirmed, pending, rejected = _merge_changes(None, plan.get("changes", []), job.user_message_id)
        clean_title = _clean_need_title(user_text, confirmed)
        need = Need(
            id=str(uuid.uuid4()),
            biz_line_id=line_id,
            name=clean_title,
            owner_id=job.actor_id,
        )
        db.add(need)
        db.flush()
        if line_id:
            sync_need_biz_lines(db, need, [line_id], primary_id=line_id)
        rule_summary = "；".join(f["text"] for f in confirmed[:2] if isinstance(f, dict) and f.get("text"))
        snapshot = StudioSnapshot(
            need_id=need.id,
            source_thread_id=job.thread_id,
            source_message_id=job.user_message_id,
            facts=confirmed,
            pending=pending,
            rejected=rejected,
            summary=rule_summary or plan.get("question") or need.name,
        )
        db.add(snapshot)
        db.flush()
        store = StudioStore(db)
        state = store.ensure_state(need.id)
        state.current_snapshot_id = snapshot.id
        state.active_job_id = job.id
        store.bind_need(job.thread_id, need.id)
        job.need_id = need.id
        db.add(StudioHistory(need_id=need.id, thread_id=job.thread_id,
            message_id=job.user_message_id, actor_id=job.actor_id, job_id=job.id,
            action="need.bound", reason="从对话建立需求草稿"))
        StudioStore(db).append_event(
            job_id,
            "need.bound",
            {"needId": str(need.id), "title": need.name},
            lease_token=token,
        )
        return need.id


def _run_prototype(factory, design, job_id, token, context, plan):
    """原型生成：使用内置直连大模型原型引擎生成自包含交互 HTML。"""
    with factory.begin() as db:
        job = _load_job(db, job_id, token, allow_cancel=True)
        step = _claim_step(db, job_id, "prototype")
        step_id = step.id
        if not job.need_id:
            raise StoreConflict("NEED_NOT_BOUND")
        need_id = job.need_id
        store = StudioStore(db)
        state = store.ensure_state(need_id)
        facts = []
        pending = []
        snapshot = db.get(StudioSnapshot, state.current_snapshot_id)
        if snapshot:
            facts = list(snapshot.facts)
            pending = list(snapshot.pending)
        base = db.get(StudioArtifact, state.proto_head_id) if state.proto_head_id else None
        revision = state.revision
        base_id = base.id if base else None
        previous_html = base.html_bytes.decode("utf-8", errors="ignore") if (base and base.html_bytes) else None
        selected = context.get("selectedRef") or {}
        if selected.get("kind") == "prototype" and selected.get("artifactId") != str(base_id):
            raise StoreConflict("HISTORICAL_PROTO_UNSUPPORTED")
        user_text = db.get(ThreadMessage, job.user_message_id).content
        actor = job.actor_id
        from app.studio.planning.discuss import retrieve_knowledge
        knowledge_snippets = retrieve_knowledge(db, context.get("bizCode"), user_text)
        StudioStore(db).append_event(job_id, "step.progress", {
            "kind": "design", "phase": "preparing", "label": "准备原型生成",
        }, lease_token=token)
        request_id = step.request_id
        if job.cancel_requested:
            raise ExecutionCanceled()

    def builtin_progress(phase, label):
        with factory.begin() as db:
            StudioStore(db).append_event(job_id, "step.progress", {
                "kind": "design", "phase": phase, "label": label,
            }, lease_token=token)

    html, entry, manifest = design.generate(
        user_text,
        facts=facts,
        pending=pending,
        previous_html=previous_html,
        knowledge_snippets=knowledge_snippets,
        on_progress=builtin_progress,
        is_canceled=lambda: _cancel_requested(factory, job_id),
    )
    run_id = request_id
    origin = "generated"

    with factory.begin() as db:
        job = _load_job(db, job_id, token)
        store = StudioStore(db)
        state = store.ensure_state(need_id)
        artifact = store.save_artifact(
            need_id=need_id,
            kind="prototype",
            expected_revision=revision,
            snapshot_id=state.current_snapshot_id,
            created_by=actor,
            html_bytes=html,
            manifest={**manifest, "entry": entry},
            origin=origin,
            message_id=job.assistant_message_id,
            job_id=job_id,
            step_key="prototype",
            parent_id=base_id,
        )
        step = db.get(StudioStep, step_id)
        step.status = "succeeded"
        step.output_id = artifact.id
        step.upstream_run_id = run_id
        StudioStore(db).append_event(
            job_id,
            "artifact.ready",
            {
                "artifactId": str(artifact.id),
                "kind": "prototype",
                "version": artifact.version,
            },
            lease_token=token,
        )
        return f"交互原型 V{artifact.version} 已生成。"


def _run_document(factory, spec, job_id, token, context, plan):
    """规格说明书：以当前快照事实与最新原型为源，生成并落盘。"""
    with factory.begin() as db:
        job = _load_job(db, job_id, token)
        step = _claim_step(db, job_id, "document")
        step_id = step.id
        if not job.need_id:
            raise StoreConflict("NEED_NOT_BOUND")
        StudioStore(db).append_event(job_id, "step.progress", {
            "kind": "spec", "phase": "running", "label": "正在生成需求规格说明书",
        }, lease_token=token)
        need_id = job.need_id
        store = StudioStore(db)
        state = store.ensure_state(need_id)
        snapshot = db.get(StudioSnapshot, state.current_snapshot_id)
        facts = [
            {
                "text": f.get("text", ""),
                "source_message_id": f.get("source_message_id"),
                "certainty": f.get("certainty", "confirmed"),
            }
            for f in (snapshot.facts if snapshot else [])
        ]
        proto = db.get(StudioArtifact, state.proto_head_id) if state.proto_head_id else None
        selected = context.get("selectedRef") or {}
        if selected.get("kind") == "prototype" and "prototype" not in plan.get("steps", []):
            proto = db.get(StudioArtifact, uuid.UUID(selected["artifactId"]))
            if proto is None or proto.need_id != need_id or proto.kind != "prototype":
                raise StoreConflict("BASE_MISMATCH")
        revision = state.revision
        actor = job.actor_id
        previous = db.get(StudioArtifact, state.doc_head_id) if state.doc_head_id else None
        snapshot_id = state.current_snapshot_id
        proto_id = proto.id if proto else None
        html = proto.html_bytes if proto else None
        entry = (proto.manifest or {}).get("entry", "原型") if proto else None
        previous_id = previous.id if previous else None
        previous_markdown = previous.markdown if previous else None
        pending = list(snapshot.pending) if snapshot else []
        rejected = list(snapshot.rejected) if snapshot else []

    request = {
        "snapshot_id": snapshot_id,
        "facts": facts,
        "pending": pending,
        "rejected": rejected,
        "source_proto_id": proto_id,
        "interaction_spec": inspect_html(html, entry)[1] if html else None,
        "previous_markdown": previous_markdown,
        "change_set": plan.get("changes", []),
        "manual_sections": [],
    }
    from app.schemas.studio.ports import SpecRequest

    output = spec.draft(SpecRequest(**request))

    with factory.begin() as db:
        job = _load_job(db, job_id, token)
        store = StudioStore(db)
        state = store.ensure_state(need_id)
        artifact = store.save_artifact(
            need_id=need_id,
            kind="document",
            expected_revision=revision,
            snapshot_id=state.current_snapshot_id,
            created_by=actor,
            markdown=output.markdown,
            message_id=job.assistant_message_id,
            parent_id=previous_id,
            gaps=[gap.model_dump(mode="json", by_alias=True) for gap in output.gaps],
            summary=output.change_summary,
            job_id=job_id,
            step_key="document",
            source_proto_id=proto_id,
        )
        step = db.get(StudioStep, step_id)
        step.status = "succeeded"
        step.output_id = artifact.id
        StudioStore(db).append_event(
            job_id,
            "artifact.ready",
            {
                "artifactId": str(artifact.id),
                "kind": "document",
                "version": artifact.version,
            },
            lease_token=token,
        )
        return f"需求规格说明书 V{artifact.version} 已生成。"


def _run_propose(factory, job_id, token, context):
    """评审提议：基于当前 head 建提议，30 分钟有效。"""
    with factory.begin() as db:
        job = _load_job(db, job_id, token)
        step = _claim_step(db, job_id, "propose")
        if not job.need_id:
            raise StoreConflict("NEED_NOT_BOUND")
        need_id = job.need_id
        store = StudioStore(db)
        state = store.ensure_state(need_id)
        service = ReviewService(db)
        proposal = service.propose(
            need_id,
            job.thread_id,
            job.actor_id,
            state.revision,
            proto_id=state.proto_head_id,
            doc_id=state.doc_head_id,
        )
        step.status = "succeeded"
        step.output_id = proposal.id
        from app.studio.queries import proposal_model
        store.append_event(job_id, "review.proposed",
                           proposal_model(db, proposal).model_dump(mode="json", by_alias=True),
                           lease_token=token)
        return "已生成评审提议，请在 30 分钟内确认纳入评审。"


def _cancel_requested(factory, job_id):
    """独立 Session 检查取消标记；查询失败按未取消处理，由租约机制兜底。"""
    try:
        with factory.begin() as db:
            job = db.get(StudioJob, job_id)
            return bool(job and job.cancel_requested)
    except Exception:
        return False


def build_studio_discusser(factory, gateway):
    """构造专职讨论与需求澄清执行器，接入当前业务空间知识库检索。"""
    from app.studio.planning.discuss import retrieve_knowledge, run_discuss

    def discusser(job_id, token, context, plan, text):
        with factory.begin() as db:
            _load_job(db, job_id, token)
            StudioStore(db).append_event(
                job_id,
                "step.progress",
                {"kind": "discuss", "phase": "running", "label": "正在结合业务资料分析"},
                lease_token=token,
            )
            snippets = retrieve_knowledge(db, context.get("bizCode"), text)
        return run_discuss(gateway, context, plan, text, knowledge_snippets=snippets)

    return discusser


def build_studio_worker(factory=None, gateway=None, *, design=None, spec=None):
    """默认 worker：使用内置直连大模型原型生成器与讨论澄清执行器。"""
    from app.agents.gateway import AiGatewayAdapter
    from app.studio.execution.worker import Worker
    from app.studio.planning import plan_turn

    if factory is None:
        from app.db import SessionLocal

        factory = SessionLocal
    if gateway is None:
        gateway = AiGatewayAdapter()
    if spec is None:
        from app.studio.specification.service import SpecificationService

        spec = SpecificationService(gateway)
    from app.config import get_settings

    settings = get_settings()
    if design is None:
        from app.studio.design import BuiltinPrototypeGenerator

        design = BuiltinPrototypeGenerator(
            gateway,
            model=getattr(settings, "studio_prototype_model", ""),
            max_tokens=int(getattr(settings, "studio_prototype_max_tokens", 32768)),
        )
    execute = build_studio_execute(
        factory, gateway, design=design, spec=spec, settings=settings
    )
    discusser = build_studio_discusser(factory, gateway)
    return Worker(
        factory,
        gateway,
        planner=plan_turn,
        design=design,
        spec=spec,
        execute=execute,
        discusser=discusser,
    )
