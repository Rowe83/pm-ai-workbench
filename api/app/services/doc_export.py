from __future__ import annotations

import html as html_lib
from pathlib import Path
from typing import Any, Dict, List, Literal, Optional, Tuple

import markdown
from jinja2 import Environment, FileSystemLoader, select_autoescape
from sqlalchemy.orm import Session

from app.models.need_message import NeedMessage, NeedMessageRole
from app.models.proto import Proto
from app.schemas.doc import Gap
from app.services.proto_service import NeedNotFound

ExportFormat = Literal["md", "html"]

_TEMPLATE_DIR = Path(__file__).resolve().parent.parent / "templates"
_jinja = Environment(
    loader=FileSystemLoader(str(_TEMPLATE_DIR)),
    autoescape=select_autoescape(["html", "xml"]),
)


class DocNotFound(Exception):
    pass


def _latest_doc_message(db: Session, need_id: str) -> NeedMessage:
    row = (
        db.query(NeedMessage)
        .filter(
            NeedMessage.need_id == need_id,
            NeedMessage.role == NeedMessageRole.doc,
        )
        .order_by(NeedMessage.created_at.desc(), NeedMessage.id.desc())
        .first()
    )
    if row is None:
        raise DocNotFound
    return row


def _page_preview_data_url(page: Dict[str, Any]) -> Optional[str]:
    for key in (
        "previewImageDataUrl",
        "preview_image_data_url",
        "previewDataUrl",
    ):
        value = page.get(key)
        if isinstance(value, str) and value.startswith("data:"):
            return value
    return None


def _proto_page_previews(db: Session, need_id: str) -> List[Dict[str, str]]:
    proto = db.query(Proto).filter(Proto.need_id == need_id).one_or_none()
    if proto is None:
        return []
    document = dict(proto.document or {})
    pages = document.get("pages") or []
    if not isinstance(pages, list):
        return []
    previews: List[Dict[str, str]] = []
    for raw in pages:
        if not isinstance(raw, dict):
            continue
        data_url = _page_preview_data_url(raw)
        if not data_url:
            continue
        name = raw.get("name")
        title = name if isinstance(name, str) and name.strip() else "页面"
        previews.append({"title": title, "data_url": data_url})
    return previews


def _gaps_from_meta(meta: Optional[Dict[str, Any]]) -> List[Gap]:
    if not meta:
        return []
    raw = meta.get("gaps")
    if not isinstance(raw, list):
        return []
    gaps: List[Gap] = []
    for item in raw:
        if not isinstance(item, dict):
            continue
        code = item.get("code")
        message = item.get("message")
        if not isinstance(code, str) or not isinstance(message, str):
            continue
        if code not in (
            "MISSING_ACCEPTANCE",
            "UNCLEAR_SCOPE",
            "NO_DECISION_LINK",
            "GENERATION_FAILED",
        ):
            continue
        ref = item.get("ref")
        gaps.append(
            Gap(
                code=code,  # type: ignore[arg-type]
                message=message,
                ref=ref if isinstance(ref, dict) else None,
            )
        )
    return gaps


def build_doc_export(
    db: Session,
    need_id: str,
    *,
    fmt: ExportFormat,
    need_title: Optional[str] = None,
) -> Tuple[bytes, str, str]:
    """Returns (body_bytes, media_type, filename)."""
    from app.models.need import Need

    if db.get(Need, need_id) is None:
        raise NeedNotFound

    message = _latest_doc_message(db, need_id)
    md = message.content or ""
    meta = dict(message.meta or {})
    gaps = _gaps_from_meta(meta)
    warnings = meta.get("structure_warnings")
    structure_warnings = (
        [w for w in warnings if isinstance(w, str)] if isinstance(warnings, list) else []
    )

    safe_name = need_id.replace("/", "_")
    if fmt == "md":
        filename = f"{safe_name}-prd.md"
        return md.encode("utf-8"), "text/markdown; charset=utf-8", filename

    body_html = markdown.markdown(md, extensions=["tables", "fenced_code"])
    gap_rows = [
        {"code": g.code, "message": html_lib.escape(g.message)} for g in gaps
    ]
    previews = _proto_page_previews(db, need_id)
    template = _jinja.get_template("doc_export.html.j2")
    html_doc = template.render(
        title=html_lib.escape(need_title or need_id),
        body_html=body_html,
        gaps=gap_rows,
        structure_warnings=[html_lib.escape(w) for w in structure_warnings],
        page_previews=previews,
    )
    filename = f"{safe_name}-prd.html"
    return html_doc.encode("utf-8"), "text/html; charset=utf-8", filename