from __future__ import annotations

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.agents import gateway as gateway_mod
from app.config import get_settings
from app.models.need import Need
from app.models.proto import Proto, ProtoStatus


@pytest.fixture(autouse=True)
def _force_stub_gateway(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("PM_AI_GATEWAY_MODE", "stub")
    get_settings.cache_clear()
    gateway_mod.get_ai_gateway.cache_clear()
    yield
    get_settings.cache_clear()
    gateway_mod.get_ai_gateway.cache_clear()


def _attach(client: TestClient, title: str = "登录改版") -> str:
    thread_id = client.post("/api/v1/threads", json={"title": title}).json()["id"]
    client.patch(f"/api/v1/threads/{thread_id}", json={"picked": ["点A"]})
    return client.post(
        f"/api/v1/threads/{thread_id}/attach-need",
        json={"title": title, "biz_code": "main_app"},
    ).json()["need_id"]


def test_generate_requires_decision(client: TestClient, db_session: Session) -> None:
    need = client.post(
        "/api/v1/needs",
        json={"name": "无结论", "biz_code": "main_app"},
    ).json()
    res = client.post(f"/api/v1/needs/{need['id']}/proto/generate")
    assert res.status_code == 400
    assert res.json()["detail"] == "NO_DECISION"


def test_generate_stub_and_get(client: TestClient, db_session: Session) -> None:
    need_id = _attach(client)
    res = client.post(f"/api/v1/needs/{need_id}/proto/generate")
    assert res.status_code == 200
    body = res.json()
    assert body["proto"]["status"] == "explore"
    assert body["proto"]["version"] == 1
    assert body["proto"]["document"]["needId"] == need_id
    assert body["proto"]["document"]["pages"]
    assert body["message"]["role"] == "proto"
    assert "探索稿 v1" in body["message"]["content"]
    assert body["message"]["meta"]["command"] == "gen_proto"
    assert body["message"]["meta"]["version"] == 1

    need = db_session.get(Need, need_id)
    assert need is not None
    assert need.proto_ready is True
    assert need.proto_final is False

    got = client.get(f"/api/v1/needs/{need_id}/proto")
    assert got.status_code == 200
    assert got.json()["version"] == 1


def test_regenerate_bumps_version(client: TestClient) -> None:
    need_id = _attach(client)
    client.post(f"/api/v1/needs/{need_id}/proto/generate")
    res = client.post(f"/api/v1/needs/{need_id}/proto/generate")
    assert res.status_code == 200
    assert res.json()["proto"]["version"] == 2


def test_get_missing_proto_404(client: TestClient) -> None:
    need_id = _attach(client)
    res = client.get(f"/api/v1/needs/{need_id}/proto")
    assert res.status_code == 404
    assert res.json()["detail"] == "PROTO_NOT_FOUND"


def test_generate_when_proto_final_403(client: TestClient, db_session: Session) -> None:
    need_id = _attach(client)
    client.post(f"/api/v1/needs/{need_id}/proto/generate")
    row = db_session.scalars(select(Proto).where(Proto.need_id == need_id)).first()
    assert row is not None
    row.status = ProtoStatus.final
    db_session.commit()

    res = client.post(f"/api/v1/needs/{need_id}/proto/generate")
    assert res.status_code == 403
    assert res.json()["detail"] == "PROTO_FINAL"


def test_get_proto_need_not_found(client: TestClient) -> None:
    res = client.get("/api/v1/needs/nonexistent-need/proto")
    assert res.status_code == 404
    assert res.json()["detail"] == "NEED_NOT_FOUND"


def test_generate_proto_need_not_found(client: TestClient) -> None:
    res = client.post("/api/v1/needs/nonexistent-need/proto/generate")
    assert res.status_code == 404
    assert res.json()["detail"] == "NEED_NOT_FOUND"


def test_finalize_and_block_regenerate(client: TestClient, db_session: Session) -> None:
    need_id = _attach(client)
    client.post(f"/api/v1/needs/{need_id}/proto/generate")
    fin = client.post(f"/api/v1/needs/{need_id}/proto/finalize")
    assert fin.status_code == 200
    assert fin.json()["proto"]["status"] == "final"
    need = db_session.get(Need, need_id)
    assert need is not None and need.proto_final is True
    assert client.post(f"/api/v1/needs/{need_id}/proto/generate").status_code == 403
    assert client.post(f"/api/v1/needs/{need_id}/proto/finalize").status_code == 200


def test_patch_explore_ok_final_forbidden(client: TestClient) -> None:
    need_id = _attach(client)
    doc = client.post(f"/api/v1/needs/{need_id}/proto/generate").json()["proto"]["document"]
    doc["elements"][0]["props"]["text"] = "改过的标题"
    ok = client.patch(
        f"/api/v1/needs/{need_id}/proto",
        json={"document": doc},
    )
    assert ok.status_code == 200
    assert ok.json()["document"]["elements"][0]["props"]["text"] == "改过的标题"
    client.post(f"/api/v1/needs/{need_id}/proto/finalize")
    bad = client.patch(
        f"/api/v1/needs/{need_id}/proto",
        json={"document": doc},
    )
    assert bad.status_code == 403


def test_needchat_gen_proto_not_stub(client: TestClient) -> None:
    need_id = _attach(client)
    res = client.post(
        f"/api/v1/needs/{need_id}/messages",
        json={"content": "生成原型", "client_command": "gen_proto"},
    )
    assert res.status_code == 200
    user, reply = res.json()["messages"]
    assert reply["role"] == "proto"
    assert "后续波次接入" not in reply["content"]
    assert client.get(f"/api/v1/needs/{need_id}/proto").status_code == 200


def test_needchat_gen_proto_validate_maps_to_422(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    import json

    from app.agents.proto_agent import ProtoAgent

    need_id = _attach(client)

    def _boom(self, **kwargs):  # noqa: ANN001
        raise json.JSONDecodeError("Unterminated string", "{", 0)

    monkeypatch.setattr(ProtoAgent, "generate", _boom)
    res = client.post(
        f"/api/v1/needs/{need_id}/messages",
        json={"content": "生成原型", "client_command": "gen_proto"},
    )
    assert res.status_code == 422
    assert res.json()["detail"] == "PROTO_VALIDATE"


def test_needchat_finalize_command(client: TestClient) -> None:
    need_id = _attach(client)
    client.post(f"/api/v1/needs/{need_id}/proto/generate")
    res = client.post(
        f"/api/v1/needs/{need_id}/messages",
        json={"content": "定稿原型", "client_command": "finalize_proto"},
    )
    assert res.status_code == 200
    assert res.json()["messages"][1]["role"] in ("proto", "system")