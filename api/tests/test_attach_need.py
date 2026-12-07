from __future__ import annotations

from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.biz_line import BizLine
from app.models.need import Need


def _thread_with_picked(client: TestClient, points: list[str]) -> str:
    thread_id = client.post("/api/v1/threads", json={"title": "登录改版？"}).json()["id"]
    if points:
        client.patch(f"/api/v1/threads/{thread_id}", json={"picked": points})
    return thread_id


def test_attach_need_creates_need_and_decision(
    client: TestClient, db_session: Session
) -> None:
    thread_id = _thread_with_picked(client, ["点A", "点B"])
    res = client.post(
        f"/api/v1/threads/{thread_id}/attach-need",
        json={"title": "登录改版", "biz_code": "main_app"},
    )
    assert res.status_code == 201
    body = res.json()
    assert body["need_id"].startswith("n_")
    assert body["decision_id"]
    assert body["thread"]["need_id"] == body["need_id"]
    assert body["thread"]["status"] == "done"

    need = db_session.get(Need, body["need_id"])
    assert need is not None
    main = db_session.scalar(select(BizLine).where(BizLine.code == "main_app"))
    assert main is not None
    assert need.biz_line_id == main.id

    detail = client.get(f"/api/v1/threads/{thread_id}").json()
    assert detail["need_id"] == body["need_id"]
    assert detail["status"] == "done"
    roles = [m["role"] for m in detail["messages"]]
    assert "system" in roles
    system = next(m for m in detail["messages"] if m["role"] == "system")
    assert system["content"] == "已挂到需求「登录改版」"

    decision = client.get(f"/api/v1/needs/{body['need_id']}/decision").json()
    texts = [row["text"] for row in decision["decided"]]
    assert texts == ["点A", "点B"]
    assert decision["thread_id"] == thread_id


def test_attach_need_requires_picked(client: TestClient) -> None:
    thread_id = _thread_with_picked(client, [])
    res = client.post(
        f"/api/v1/threads/{thread_id}/attach-need",
        json={"biz_code": "intensive"},
    )
    assert res.status_code == 400
    assert res.json()["detail"] == "NO_PICKED"


def test_attach_need_requires_biz_code(client: TestClient) -> None:
    thread_id = _thread_with_picked(client, ["点1"])
    res = client.post(f"/api/v1/threads/{thread_id}/attach-need", json={})
    assert res.status_code == 400
    assert res.json()["detail"] == "BIZ_CODE_REQUIRED"


def test_attach_need_unknown_biz_code(client: TestClient) -> None:
    thread_id = _thread_with_picked(client, ["点1"])
    res = client.post(
        f"/api/v1/threads/{thread_id}/attach-need",
        json={"biz_code": "no_such_line"},
    )
    assert res.status_code == 400
    assert res.json()["detail"] == "UNKNOWN_BIZ_CODE"


def test_attach_need_already_attached(client: TestClient) -> None:
    thread_id = _thread_with_picked(client, ["点1"])
    first = client.post(
        f"/api/v1/threads/{thread_id}/attach-need",
        json={"biz_code": "intensive"},
    )
    assert first.status_code == 201
    second = client.post(
        f"/api/v1/threads/{thread_id}/attach-need",
        json={"biz_code": "intensive"},
    )
    assert second.status_code == 409
    assert second.json()["detail"] == "ALREADY_ATTACHED"


def test_attach_need_thread_not_found(client: TestClient) -> None:
    res = client.post(
        "/api/v1/threads/00000000-0000-0000-0000-000000000000/attach-need",
        json={"biz_code": "intensive"},
    )
    assert res.status_code == 404
    assert res.json()["detail"] == "THREAD_NOT_FOUND"


def test_attach_need_resolves_message_ids_to_content(client: TestClient) -> None:
    thread_id = client.post("/api/v1/threads", json={"title": "收进整句"}).json()[
        "id"
    ]
    posted = client.post(
        f"/api/v1/threads/{thread_id}/messages",
        json={"content": "用户补充"},
    )
    assert posted.status_code == 200
    assert "text/event-stream" in posted.headers.get("content-type", "")
    detail = client.get(f"/api/v1/threads/{thread_id}").json()
    assistant = next(m for m in detail["messages"] if m["role"] == "assistant")
    client.patch(
        f"/api/v1/threads/{thread_id}",
        json={"picked": [assistant["id"]]},
    )

    res = client.post(
        f"/api/v1/threads/{thread_id}/attach-need",
        json={"biz_code": "platform"},
    )
    assert res.status_code == 201
    body = res.json()
    decision = client.get(f"/api/v1/needs/{body['need_id']}/decision").json()
    texts = [row["text"] for row in decision["decided"]]
    assert texts == [assistant["content"]]
    assert assistant["id"] not in texts


def test_attach_need_resolves_pickable_point_keys(client: TestClient) -> None:
    thread_id = client.post("/api/v1/threads", json={"title": "勾选要点"}).json()[
        "id"
    ]
    posted = client.post(
        f"/api/v1/threads/{thread_id}/messages",
        json={"content": "用户补充"},
    )
    assert posted.status_code == 200
    detail = client.get(f"/api/v1/threads/{thread_id}").json()
    assistant = next(m for m in detail["messages"] if m["role"] == "assistant")
    point_key = f"{assistant['id']}::支持短信登录"
    client.patch(
        f"/api/v1/threads/{thread_id}",
        json={"picked": [point_key]},
    )

    res = client.post(
        f"/api/v1/threads/{thread_id}/attach-need",
        json={"biz_code": "platform"},
    )
    assert res.status_code == 201
    body = res.json()
    decision = client.get(f"/api/v1/needs/{body['need_id']}/decision").json()
    texts = [row["text"] for row in decision["decided"]]
    assert texts == ["支持短信登录"]

