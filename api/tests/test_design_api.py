from __future__ import annotations

from typing import Any, Dict, List, Optional
from urllib.parse import quote

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.config import get_settings
from app.design.open_design_adapter import OpenDesignAdapter, OpenDesignAdapterError
from app.services import design_project_service as svc


class FakeAdapter:
    """内存假上游，模拟 OD daemon。"""

    def __init__(self) -> None:
        self.projects: Dict[str, Dict[str, Any]] = {}
        self.files: Dict[str, List[Dict[str, Any]]] = {}
        self.created: List[Dict[str, Any]] = []
        self.fail_create = False
        self.create_then_fail = False
        self.export_bytes = b"<html>prototype</html>"

    def configured(self) -> bool:
        return True

    def close(self) -> None:
        return None

    def health(self) -> Dict[str, Any]:
        return {"reachable": True, "detail": "ok"}

    def create_project(
        self,
        project_id: str,
        conversation_id: str,
        name: str,
        custom_instructions: str,
        skip_discovery_brief: bool = True,
    ) -> Dict[str, Any]:
        if self.fail_create:
            raise OpenDesignAdapterError("OPEN_DESIGN_UNREACHABLE")
        if self.create_then_fail:
            self.projects[project_id] = {"id": project_id}
            self.created.append(
                {
                    "id": project_id,
                    "conversationId": conversation_id,
                    "name": name,
                    "customInstructions": custom_instructions,
                    "skipDiscoveryBrief": skip_discovery_brief,
                }
            )
            raise OpenDesignAdapterError("OPEN_DESIGN_UNREACHABLE")
        self.created.append(
            {
                "id": project_id,
                "conversationId": conversation_id,
                "name": name,
                "customInstructions": custom_instructions,
                "skipDiscoveryBrief": skip_discovery_brief,
            }
        )
        self.projects[project_id] = {"id": project_id}
        return {"project": {"id": project_id}, "conversationId": conversation_id}

    def get_project(self, project_id: str) -> Optional[Dict[str, Any]]:
        return self.projects.get(project_id)

    def patch_custom_instructions(
        self, project_id: str, custom_instructions: str
    ) -> None:
        self.projects.setdefault(project_id, {"id": project_id})[
            "customInstructions"
        ] = custom_instructions

    def list_files(self, project_id: str) -> List[Dict[str, Any]]:
        return self.files.get(project_id, [])

    @staticmethod
    def pick_html_entry(files: List[Dict[str, Any]]) -> Optional[str]:
        return OpenDesignAdapter.pick_html_entry(files)

    def export_html(self, project_id: str, file_name: str) -> bytes:
        return self.export_bytes


@pytest.fixture()
def fake_adapter(monkeypatch: pytest.MonkeyPatch) -> Any:
    fake = FakeAdapter()
    monkeypatch.setattr(svc, "build_adapter", lambda settings: fake)
    monkeypatch.setenv("PM_OPEN_DESIGN_ENABLED", "true")
    monkeypatch.setenv("PM_OPEN_DESIGN_WEB_URL", "http://od.local:7457")
    get_settings.cache_clear()
    yield fake
    get_settings.cache_clear()


def _make_need(client: TestClient, name: str = "授信审批查询优化") -> str:
    res = client.post("/api/v1/needs", json={"name": name, "biz_code": "main_app"})
    assert res.status_code == 201
    return res.json()["id"]


def test_disabled_by_default(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.delenv("PM_OPEN_DESIGN_ENABLED", raising=False)
    get_settings.cache_clear()

    res = client.get("/api/v1/design/status")
    assert res.status_code == 200
    assert res.json()["configured"] is False

    need_id = _make_need(client)
    got = client.get(f"/api/v1/needs/{need_id}/design")
    assert got.status_code == 503
    assert got.json()["detail"] == "OPEN_DESIGN_DISABLED"
    created = client.post(f"/api/v1/needs/{need_id}/design", json={"summary": "s"})
    assert created.status_code == 503
    assert created.json()["detail"] == "OPEN_DESIGN_DISABLED"


def test_none_state_then_create(client: TestClient, fake_adapter: FakeAdapter) -> None:
    need_id = _make_need(client)
    before = client.get(f"/api/v1/needs/{need_id}/design")
    assert before.status_code == 200
    assert before.json()["state"] == "none"
    assert before.json()["need"]["summary"]  # 默认摘要非空

    created = client.post(
        f"/api/v1/needs/{need_id}/design", json={"summary": "最简需求摘要"}
    )
    assert created.status_code == 201
    body = created.json()
    assert body["state"] == "ready"
    assert body["context_changed"] is False
    assert body["binding"]["od_project_id"].startswith("zx-")
    assert body["binding"]["od_conversation_id"].startswith("zx-")
    assert body["editor_url"].startswith("http://od.local:7457/projects/")
    assert fake_adapter.created[0]["skipDiscoveryBrief"] is True
    assert "pendingPrompt" not in fake_adapter.created[0]
    assert "最简需求摘要" in fake_adapter.created[0]["customInstructions"]

    again = client.post(
        f"/api/v1/needs/{need_id}/design", json={"summary": "改一下"}
    )
    assert again.status_code == 200
    assert len(fake_adapter.created) == 1  # 幂等，不重复建


def test_create_failure_then_retry_same_project_id(
    client: TestClient, fake_adapter: FakeAdapter
) -> None:
    need_id = _make_need(client, "失败重试")
    fake_adapter.fail_create = True
    first = client.post(f"/api/v1/needs/{need_id}/design", json={"summary": "s"})
    assert first.status_code == 502
    assert first.json()["detail"] == "OPEN_DESIGN_UNREACHABLE"
    failed = client.get(f"/api/v1/needs/{need_id}/design").json()
    assert failed["state"] == "failed"
    assert failed["error"] == "OPEN_DESIGN_UNREACHABLE"
    first_project = failed["binding"]["od_project_id"]
    first_conversation = failed["binding"]["od_conversation_id"]

    fake_adapter.fail_create = False
    second = client.post(f"/api/v1/needs/{need_id}/design", json={"summary": "s"})
    assert second.status_code == 201
    assert len(fake_adapter.created) == 1
    assert fake_adapter.created[0]["id"] == first_project
    assert fake_adapter.created[0]["conversationId"] == first_conversation


def test_create_failure_converges_when_upstream_exists(
    client: TestClient, fake_adapter: FakeAdapter
) -> None:
    need_id = _make_need(client, "超时已建")
    fake_adapter.create_then_fail = True
    res = client.post(f"/api/v1/needs/{need_id}/design", json={"summary": "s"})
    assert res.status_code == 201
    assert res.json()["state"] == "ready"
    assert res.json()["error"] is None


def test_overlong_and_empty_summary_rejected(
    client: TestClient, fake_adapter: FakeAdapter
) -> None:
    need_id = _make_need(client, "超长")
    over = client.post(
        f"/api/v1/needs/{need_id}/design", json={"summary": "字" * 5001}
    )
    assert over.status_code == 400
    assert over.json()["detail"] == "DESIGN_CONTEXT_TOO_LONG"

    empty = client.post(f"/api/v1/needs/{need_id}/design", json={"summary": "   "})
    assert empty.status_code == 400
    assert empty.json()["detail"] == "DESIGN_SUMMARY_EMPTY"
    assert fake_adapter.created == []


def test_artifacts_entry_not_hardcoded(
    client: TestClient, fake_adapter: FakeAdapter
) -> None:
    need_id = _make_need(client, "产物")
    res = client.post(f"/api/v1/needs/{need_id}/design", json={"summary": "s"})
    project_id = res.json()["binding"]["od_project_id"]
    fake_adapter.files[project_id] = [
        {"name": "index.html", "kind": "html"},
        {
            "name": "weather-display.html",
            "kind": "html",
            "artifactManifest": {
                "kind": "html",
                "entry": "weather-display.html",
                "status": "complete",
            },
        },
    ]
    art = client.get(f"/api/v1/needs/{need_id}/design/artifacts")
    assert art.status_code == 200
    assert art.json()["entry"] == "weather-display.html"
    assert "weather-display.html" in art.json()["files"]


def test_export_returns_attachment(
    client: TestClient, fake_adapter: FakeAdapter
) -> None:
    need_name = "导出"
    need_id = _make_need(client, need_name)
    res = client.post(f"/api/v1/needs/{need_id}/design", json={"summary": "s"})
    project_id = res.json()["binding"]["od_project_id"]
    fake_adapter.files[project_id] = [
        {
            "name": "weather-display.html",
            "kind": "html",
            "artifactManifest": {
                "kind": "html",
                "entry": "weather-display.html",
                "status": "complete",
            },
        },
    ]
    out = client.get(f"/api/v1/needs/{need_id}/design/export")
    assert out.status_code == 200
    assert out.content == b"<html>prototype</html>"
    disposition = out.headers["content-disposition"]
    assert "attachment" in disposition
    expected = quote(f"{need_name}.html", safe="")
    assert f"filename*=UTF-8''{expected}" in disposition


def test_export_requires_ready_binding_and_html_entry(
    client: TestClient, fake_adapter: FakeAdapter
) -> None:
    need_id = _make_need(client, "缺少产物")
    missing = client.get(f"/api/v1/needs/{need_id}/design/export")
    assert missing.status_code == 409
    assert missing.json()["detail"] == "DESIGN_NOT_CREATED"

    client.post(f"/api/v1/needs/{need_id}/design", json={"summary": "s"})
    empty = client.get(f"/api/v1/needs/{need_id}/design/export")
    assert empty.status_code == 404
    assert empty.json()["detail"] == "DESIGN_ARTIFACT_MISSING"


def test_context_changed_and_refresh(
    client: TestClient,
    db_session: Session,
    fake_adapter: FakeAdapter,
) -> None:
    from app.models.need import Need

    need_id = _make_need(client, "刷新上下文")
    default_summary = client.get(f"/api/v1/needs/{need_id}/design").json()["need"][
        "summary"
    ]
    created = client.post(
        f"/api/v1/needs/{need_id}/design", json={"summary": default_summary}
    )
    assert created.status_code == 201
    assert created.json()["context_changed"] is False
    # 不改需求：hash 一致
    assert client.get(f"/api/v1/needs/{need_id}/design").json()["context_changed"] is False

    need = db_session.get(Need, need_id)
    assert need is not None
    need.name = "刷新上下文 v2"
    db_session.commit()
    changed = client.get(f"/api/v1/needs/{need_id}/design").json()
    assert changed["context_changed"] is True
    assert "刷新上下文 v2" in changed["need"]["summary"]

    refreshed = client.post(
        f"/api/v1/needs/{need_id}/design/refresh-context",
        json={"summary": changed["need"]["summary"]},
    )
    assert refreshed.status_code == 200
    assert refreshed.json()["context_changed"] is False
    project_id = created.json()["binding"]["od_project_id"]
    instructions = fake_adapter.projects[project_id]["customInstructions"]
    assert instructions.startswith(svc.CONTEXT_PREFIX)
    assert "刷新上下文 v2" in instructions


def test_context_changed_when_decision_conclusion_changes(
    client: TestClient, fake_adapter: FakeAdapter
) -> None:
    need_id = _make_need(client, "结论变化")
    created = client.post(
        f"/api/v1/needs/{need_id}/design", json={"summary": "自定义摘要"}
    )
    assert created.status_code == 201
    assert created.json()["context_changed"] is False

    decision = client.post(
        f"/api/v1/needs/{need_id}/decision",
        json={"decided": [{"text": "审批页支持批量处理"}]},
    )
    assert decision.status_code == 201

    changed = client.get(f"/api/v1/needs/{need_id}/design").json()
    assert changed["context_changed"] is True
    assert "审批页支持批量处理" in changed["need"]["summary"]

    refreshed = client.post(
        f"/api/v1/needs/{need_id}/design/refresh-context",
        json={"summary": changed["need"]["summary"]},
    )
    assert refreshed.status_code == 200
    assert refreshed.json()["context_changed"] is False
    project_id = created.json()["binding"]["od_project_id"]
    instructions = fake_adapter.projects[project_id]["customInstructions"]
    assert "审批页支持批量处理" in instructions


def test_creating_binding_recovers_when_upstream_exists(
    client: TestClient, db_session: Session, fake_adapter: FakeAdapter
) -> None:
    from app.models.design_project import DesignProject, DesignProjectStatus
    from app.models.need import Need

    need_id = _make_need(client, "中断恢复")
    need = db_session.get(Need, need_id)
    assert need is not None
    row = DesignProject(
        need_id=need_id,
        od_project_id="zx-recover",
        od_conversation_id="conv-1",
        context_hash="h",
        context_text="t",
        status=DesignProjectStatus.creating,
    )
    db_session.add(row)
    db_session.commit()
    fake_adapter.projects["zx-recover"] = {"id": "zx-recover"}

    body = client.get(f"/api/v1/needs/{need_id}/design").json()
    assert body["state"] == "ready"
    assert body["binding"]["od_project_id"] == "zx-recover"
