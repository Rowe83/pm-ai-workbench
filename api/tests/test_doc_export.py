from __future__ import annotations

from typing import Any, Iterator

import pytest
from fastapi.testclient import TestClient

from app.agents import gateway as gateway_mod
from app.config import get_settings
from app.models.need_message import NeedMessage, NeedMessageRole
from app.services.doc_service import persist_doc_draft
from app.schemas.doc import Gap


def _full_markdown() -> str:
    return (
        "# 背景\n背景说明\n\n"
        "# 目标\n目标说明\n\n"
        "# 范围\n范围说明\n\n"
        "# 页面与交互概览\n交互说明\n\n"
        "# 验收要点\n验收说明\n"
    )


class _FakeGateway:
    def chat_stream(self, messages: list[dict[str, str]], **_: Any) -> Iterator[str]:
        yield _full_markdown()

    def chat(self, messages: list[dict[str, str]], **_: Any) -> dict[str, Any]:
        return {"choices": [{"message": {"content": "[]"}}]}


@pytest.fixture(autouse=True)
def _force_stub_gateway(monkeypatch: pytest.MonkeyPatch) -> Iterator[None]:
    monkeypatch.setenv("PM_AI_GATEWAY_MODE", "stub")
    get_settings.cache_clear()
    gateway_mod.get_ai_gateway.cache_clear()
    monkeypatch.setattr(
        "app.services.doc_service.get_ai_gateway", lambda: _FakeGateway()
    )
    yield
    get_settings.cache_clear()
    gateway_mod.get_ai_gateway.cache_clear()


def _attach_final(client: TestClient, title: str) -> str:
    thread_id = client.post("/api/v1/threads", json={"title": title}).json()["id"]
    client.patch(f"/api/v1/threads/{thread_id}", json={"picked": ["点A"]})
    need_id = client.post(
        f"/api/v1/threads/{thread_id}/attach-need",
        json={"title": title, "biz_code": "main_app"},
    ).json()["need_id"]
    client.post(f"/api/v1/needs/{need_id}/proto/generate")
    client.post(f"/api/v1/needs/{need_id}/proto/finalize")
    return need_id


def test_export_md_attachment(client: TestClient) -> None:
    need_id = _attach_final(client, "ExportMd")
    client.post(f"/api/v1/needs/{need_id}/doc/generate")
    res = client.get(f"/api/v1/needs/{need_id}/doc/export?format=md")
    assert res.status_code == 200
    assert res.headers["content-type"].startswith("text/markdown")
    assert "attachment" in res.headers.get("content-disposition", "")
    assert res.text.startswith("# 背景")


def test_export_html_self_contained(client: TestClient) -> None:
    need_id = _attach_final(client, "ExportHtml")
    client.post(f"/api/v1/needs/{need_id}/doc/generate")
    res = client.get(f"/api/v1/needs/{need_id}/doc/export?format=html")
    assert res.status_code == 200
    assert res.headers["content-type"].startswith("text/html")
    body = res.text
    assert "<style>" in body
    assert "背景" in body
    assert "http://" not in body and "https://" not in body


def test_export_doc_not_found(client: TestClient) -> None:
    need_id = _attach_final(client, "ExportNone")
    res = client.get(f"/api/v1/needs/{need_id}/doc/export?format=md")
    assert res.status_code == 404
    assert res.json()["detail"] == "DOC_NOT_FOUND"


def test_draft_version_increments(client: TestClient, db_session) -> None:
    need_id = _attach_final(client, "DraftVer")
    client.post(f"/api/v1/needs/{need_id}/doc/generate")
    client.post(f"/api/v1/needs/{need_id}/doc/generate")
    docs = (
        db_session.query(NeedMessage)
        .filter(
            NeedMessage.need_id == need_id,
            NeedMessage.role == NeedMessageRole.doc,
        )
        .order_by(NeedMessage.created_at.asc())
        .all()
    )
    assert len(docs) == 2
    v1 = docs[0].meta.get("draft_version")
    v2 = docs[1].meta.get("draft_version")
    assert v1 == 1
    assert v2 == 2


def test_export_html_embeds_preview_data_url(client: TestClient, db_session) -> None:
    need_id = _attach_final(client, "ExportPreview")
    from app.models.proto import Proto

    proto = db_session.query(Proto).filter(Proto.need_id == need_id).one()
    doc = dict(proto.document or {})
    pages = list(doc.get("pages") or [])
    if pages:
        page = dict(pages[0])
        page["previewImageDataUrl"] = "data:image/png;base64,aaaa"
        pages[0] = page
        doc["pages"] = pages
        proto.document = doc
        db_session.commit()

    persist_doc_draft(
        db_session,
        need_id,
        markdown=_full_markdown(),
        gaps=[],
        proto_version=1,
        draft_version=1,
        structure_warnings=[],
    )

    res = client.get(f"/api/v1/needs/{need_id}/doc/export?format=html")
    assert res.status_code == 200
    if pages:
        assert "data:image/png;base64,aaaa" in res.text