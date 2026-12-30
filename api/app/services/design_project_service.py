"""需求 ↔ Open Design 设计项目的绑定、状态机与产物读取。"""

from __future__ import annotations

import hashlib
import logging
import uuid
from typing import Any, Dict, Optional, Tuple
from urllib.parse import quote

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import Settings, get_settings
from app.design.open_design_adapter import (
    MAX_CONTEXT_UTF16,
    OpenDesignAdapter,
    OpenDesignAdapterError,
    js_length,
)
from app.models.decision import Decision
from app.models.design_project import DesignProject, DesignProjectStatus
from app.models.need import Need

logger = logging.getLogger(__name__)


class DesignError(Exception):
    def __init__(self, code: str, status_code: int) -> None:
        super().__init__(code)
        self.code = code
        self.status_code = status_code


CONTEXT_PREFIX = (
    "【生成约束】\n"
    "- 只使用虚构数据，页面标注「示例数据」与「待确认规则」\n"
    "- 输出单个 HTML 文件，可交互、可直接评审\n"
    "- 先按下面需求直接生成，不要再反问需求细节\n\n"
)

SUMMARY_REQUIREMENT = (
    "【要求】生成单文件高保真 HTML 原型，仅使用虚构数据；"
    "页面标注待确认规则与示例数据。"
)


def build_adapter(settings: Optional[Settings] = None) -> OpenDesignAdapter:
    cfg = settings or get_settings()
    return OpenDesignAdapter(
        base_url=cfg.pm_open_design_daemon_url,
        timeout=cfg.pm_open_design_timeout_s,
    )


def _need_or_404(db: Session, need_id: str) -> Need:
    need = db.get(Need, need_id)
    if need is None:
        raise DesignError("NEED_NOT_FOUND", 404)
    return need


def _item_text(item: Any) -> str:
    if isinstance(item, dict):
        for key in ("text", "title", "content", "summary"):
            value = item.get(key)
            if isinstance(value, str) and value.strip():
                return value.strip()
        return ""
    return str(item).strip() if item is not None else ""


def build_design_summary(db: Session, need: Need) -> str:
    lines = [f"【需求】{need.name}"]
    decision = db.scalar(select(Decision).where(Decision.need_id == need.id))
    decided = [_item_text(i) for i in (decision.decided if decision else [])]
    pending = [_item_text(i) for i in (decision.pending if decision else [])]
    decided = [x for x in decided if x]
    pending = [x for x in pending if x]
    if decided:
        lines.append("【已定结论】")
        lines.extend(f"- {text}" for text in decided)
    if pending:
        lines.append("【未定 / 待核实】")
        lines.extend(f"- {text}" for text in pending)
    lines.append(SUMMARY_REQUIREMENT)
    return "\n".join(lines)


def compose_context(summary: str) -> str:
    trimmed = (summary or "").strip()
    if not trimmed:
        raise DesignError("DESIGN_SUMMARY_EMPTY", 400)
    text = f"{CONTEXT_PREFIX}{trimmed}"
    if js_length(text) > MAX_CONTEXT_UTF16:
        raise DesignError("DESIGN_CONTEXT_TOO_LONG", 400)
    return text


def _hash(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def _context_hash(summary: str) -> str:
    return _hash(f"{CONTEXT_PREFIX}{(summary or '').strip()}")


def _default_context_hash(db: Session, need: Need) -> str:
    return _context_hash(build_design_summary(db, need))


def _new_od_id() -> str:
    return f"zx-{uuid.uuid4().hex}"


def _editor_url(project_id: str, conversation_id: str) -> str:
    base = get_settings().pm_open_design_web_url.rstrip("/")
    return (
        f"{base}/projects/{quote(project_id, safe='')}"
        f"/conversations/{quote(conversation_id, safe='')}"
    )


def _upstream_error_status(code: str) -> int:
    if code == "DESIGN_CONTEXT_TOO_LONG":
        return 400
    return 502


def _binding_of(row: Optional[DesignProject]) -> Optional[Dict[str, str]]:
    if row is None:
        return None
    return {
        "od_project_id": row.od_project_id,
        "od_conversation_id": row.od_conversation_id,
        "status": row.status.value,
    }


def _files_of(
    row: DesignProject, adapter: Any, strict: bool = False
) -> Dict[str, Any]:
    try:
        files = adapter.list_files(row.od_project_id)
    except OpenDesignAdapterError as exc:
        if strict:
            raise DesignError(exc.code, _upstream_error_status(exc.code)) from exc
        return {"entry": None, "files": []}
    entry = adapter.pick_html_entry(files)
    names = [
        item["name"]
        for item in files
        if isinstance(item, dict) and isinstance(item.get("name"), str)
    ]
    return {"entry": entry, "files": names}


def _recover_creating(db: Session, row: DesignProject, adapter: Any) -> None:
    """creating 中断后的收敛：上游存在则就绪，其余留给重试。"""
    if row.status != DesignProjectStatus.creating:
        return
    try:
        project = adapter.get_project(row.od_project_id)
    except OpenDesignAdapterError:
        return
    if project is not None:
        row.status = DesignProjectStatus.ready
        row.last_error = None
        db.add(row)
        db.commit()


def _load_row(db: Session, need_id: str) -> Optional[DesignProject]:
    return db.scalar(select(DesignProject).where(DesignProject.need_id == need_id))


def get_design(db: Session, need_id: str, adapter: Any) -> Dict[str, Any]:
    need = _need_or_404(db, need_id)
    summary = build_design_summary(db, need)
    current_hash = _context_hash(summary)
    row = _load_row(db, need_id)
    if row is not None:
        _recover_creating(db, row, adapter)
    state = row.status.value if row is not None else "none"
    artifacts = (
        _files_of(row, adapter)
        if row is not None and row.status == DesignProjectStatus.ready
        else None
    )
    return {
        "state": state,
        "need": {
            "id": need.id,
            "name": need.name,
            "summary": summary,
            "context_hash": current_hash,
        },
        "context_changed": bool(row is not None and row.context_hash != current_hash),
        "binding": _binding_of(row),
        "artifacts": artifacts,
        "editor_url": (
            _editor_url(row.od_project_id, row.od_conversation_id)
            if row is not None
            else None
        ),
        "error": row.last_error if row is not None else None,
    }


def create_design(
    db: Session, need_id: str, summary: str, adapter: Any
) -> Tuple[Dict[str, Any], int]:
    settings = get_settings()
    if not settings.pm_open_design_enabled:
        raise DesignError("OPEN_DESIGN_DISABLED", 503)
    need = _need_or_404(db, need_id)
    context_text = compose_context(summary)
    context_hash = _default_context_hash(db, need)
    row = _load_row(db, need_id)

    if row is not None and row.status == DesignProjectStatus.ready:
        return get_design(db, need_id, adapter), 200
    if row is None:
        row = DesignProject(
            need_id=need_id,
            od_project_id=_new_od_id(),
            od_conversation_id=_new_od_id(),
            context_hash=context_hash,
            context_text=context_text,
            status=DesignProjectStatus.creating,
        )
        db.add(row)
        db.commit()
    else:
        _recover_creating(db, row, adapter)
        if row.status == DesignProjectStatus.ready:
            return get_design(db, need_id, adapter), 200
        row.context_text = context_text
        row.context_hash = context_hash
        row.status = DesignProjectStatus.creating
        row.last_error = None
        db.add(row)
        db.commit()

    try:
        result = adapter.create_project(
            row.od_project_id,
            row.od_conversation_id,
            need.name[:120],
            context_text,
            skip_discovery_brief=True,
        )
    except OpenDesignAdapterError as exc:
        # 上游可能已建成功（超时等）：按预分配 ID 探测收敛
        try:
            existing = adapter.get_project(row.od_project_id)
        except OpenDesignAdapterError:
            existing = None
        if existing is None:
            row.status = DesignProjectStatus.failed
            row.last_error = exc.code
            db.add(row)
            db.commit()
            logger.info(
                "design create failed need=%s code=%s", need_id, exc.code
            )
            raise DesignError(exc.code, _upstream_error_status(exc.code)) from exc
    else:
        conversation_id = (
            result.get("conversationId") if isinstance(result, dict) else None
        )
        if isinstance(conversation_id, str) and conversation_id.strip():
            row.od_conversation_id = conversation_id.strip()

    row.status = DesignProjectStatus.ready
    row.last_error = None
    db.add(row)
    db.commit()
    logger.info("design ready need=%s project=%s", need_id, row.od_project_id)
    return get_design(db, need_id, adapter), 201


def refresh_design_context(
    db: Session, need_id: str, summary: str, adapter: Any
) -> Dict[str, Any]:
    need = _need_or_404(db, need_id)
    row = _load_row(db, need_id)
    if row is None or row.status != DesignProjectStatus.ready:
        raise DesignError("DESIGN_NOT_CREATED", 409)
    context_text = compose_context(summary)
    try:
        adapter.patch_custom_instructions(row.od_project_id, context_text)
    except OpenDesignAdapterError as exc:
        raise DesignError(exc.code, _upstream_error_status(exc.code)) from exc
    row.context_text = context_text
    row.context_hash = _default_context_hash(db, need)
    db.add(row)
    db.commit()
    return get_design(db, need_id, adapter)


def _ready_row(db: Session, need_id: str) -> DesignProject:
    _need_or_404(db, need_id)
    row = _load_row(db, need_id)
    if row is None or row.status != DesignProjectStatus.ready:
        raise DesignError("DESIGN_NOT_CREATED", 409)
    return row


def get_design_artifacts(db: Session, need_id: str, adapter: Any) -> Dict[str, Any]:
    row = _ready_row(db, need_id)
    return _files_of(row, adapter, strict=True)


def export_design_html(db: Session, need_id: str, adapter: Any) -> Tuple[bytes, str]:
    need = _need_or_404(db, need_id)
    row = _ready_row(db, need_id)
    try:
        files = adapter.list_files(row.od_project_id)
    except OpenDesignAdapterError as exc:
        raise DesignError(exc.code, _upstream_error_status(exc.code)) from exc
    entry = adapter.pick_html_entry(files)
    if not entry:
        raise DesignError("DESIGN_ARTIFACT_MISSING", 404)
    try:
        data = adapter.export_html(row.od_project_id, entry)
    except OpenDesignAdapterError as exc:
        raise DesignError(exc.code, _upstream_error_status(exc.code)) from exc
    return data, f"{need.name}.html"
