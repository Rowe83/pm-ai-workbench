from __future__ import annotations

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.agents import gateway as gateway_mod
from app.config import get_settings


@pytest.fixture(autouse=True)
def _force_stub_gateway(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("PM_AI_GATEWAY_MODE", "stub")
    get_settings.cache_clear()
    gateway_mod.get_ai_gateway.cache_clear()
    yield
    get_settings.cache_clear()
    gateway_mod.get_ai_gateway.cache_clear()


def _attach(client: TestClient, title: str = "Gen+") -> str:
    thread_id = client.post("/api/v1/threads", json={"title": title}).json()["id"]
    client.patch(f"/api/v1/threads/{thread_id}", json={"picked": ["点A"]})
    return client.post(
        f"/api/v1/threads/{thread_id}/attach-need",
        json={"title": title, "biz_code": "main_app"},
    ).json()["need_id"]


def _collect_types(node: dict) -> set[str]:
    found = {node["type"]}
    for child in node.get("children") or []:
        found |= _collect_types(child)
    return found


def _count_type(node: dict, type_name: str) -> int:
    n = 1 if node.get("type") == type_name else 0
    for child in node.get("children") or []:
        n += _count_type(child, type_name)
    return n


def test_generate_default_h5_has_tree(client: TestClient) -> None:
    need_id = _attach(client)
    res = client.post(f"/api/v1/needs/{need_id}/proto/generate")
    assert res.status_code == 200
    doc = res.json()["proto"]["document"]
    assert doc["layoutIntent"] == "h5"
    assert doc["viewport"] == {"w": 375, "h": 600}
    page = doc["pages"][0]
    assert "tree" in page
    types = _collect_types(page["tree"])
    # D2 stub uses PageShell+NavBar; legacy trees still use section/footer.
    if "NavBar" in types:
        assert "PageShell" in types
    else:
        assert "section" in types
        sections = _count_type(page["tree"], "section")
        footers = _count_type(page["tree"], "footer")
        assert sections >= 2 or (sections >= 1 and footers >= 1)


def test_generate_admin_skeleton(client: TestClient) -> None:
    need_id = _attach(client, "中台")
    res = client.post(
        f"/api/v1/needs/{need_id}/proto/generate",
        json={"layoutIntent": "admin"},
    )
    assert res.status_code == 200
    doc = res.json()["proto"]["document"]
    assert doc["layoutIntent"] == "admin"
    assert doc["viewport"] == {"w": 960, "h": 640}
    types = _collect_types(doc["pages"][0]["tree"])
    assert {"header", "sidebar", "main"} <= types


def test_generate_invalid_intent(client: TestClient) -> None:
    need_id = _attach(client)
    res = client.post(
        f"/api/v1/needs/{need_id}/proto/generate",
        json={"layoutIntent": "tablet"},
    )
    assert res.status_code == 400
    assert res.json()["detail"] == "PROTO_INTENT"


def test_flat_document_get_still_ok(client: TestClient, db_session: Session) -> None:
    from app.models.proto import Proto

    need_id = _attach(client, "旧稿")
    client.post(f"/api/v1/needs/{need_id}/proto/generate")
    row = db_session.query(Proto).filter(Proto.need_id == need_id).one()
    flat = {
        "needId": need_id,
        "version": row.version,
        "status": "explore",
        "fidelity": "L2",
        "viewport": {"w": 375, "h": 600},
        "pages": [{"id": "page-0", "name": "旧页", "order": 0}],
        "elements": [
            {
                "id": "el-1",
                "pageId": "page-0",
                "name": "标题",
                "role": "title",
                "docClauseId": None,
                "props": {"text": "旧"},
            }
        ],
        "changes": [],
    }
    row.document = flat
    db_session.commit()
    got = client.get(f"/api/v1/needs/{need_id}/proto")
    assert got.status_code == 200
    assert "tree" not in got.json()["document"]["pages"][0]
