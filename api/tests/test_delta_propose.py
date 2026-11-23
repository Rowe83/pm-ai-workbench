from __future__ import annotations

import json
from typing import List, Tuple

from fastapi.testclient import TestClient


def _parse_sse(body: str) -> List[Tuple[str, dict]]:
    events: List[Tuple[str, dict]] = []
    event_name = "message"
    data_lines: List[str] = []
    for line in body.splitlines():
        if line.startswith("event:"):
            event_name = line[6:].strip()
        elif line.startswith("data:"):
            data_lines.append(line[5:].lstrip())
        elif line == "":
            if data_lines:
                events.append((event_name, json.loads("\n".join(data_lines))))
            event_name = "message"
            data_lines = []
    if data_lines:
        events.append((event_name, json.loads("\n".join(data_lines))))
    return events


def _attach_thread(client: TestClient) -> str:
    thread_id = client.post("/api/v1/threads", json={"title": "登录改版？"}).json()["id"]
    client.patch(f"/api/v1/threads/{thread_id}", json={"picked": ["验证码 4 位"]})
    res = client.post(
        f"/api/v1/threads/{thread_id}/attach-need",
        json={"biz_code": "main_app"},
    )
    assert res.status_code == 201
    return thread_id


def test_attached_thread_emits_proposal_and_persists_delta(client: TestClient) -> None:
    thread_id = _attach_thread(client)
    posted = client.post(
        f"/api/v1/threads/{thread_id}/messages",
        json={"content": "验证码改成 4 位，超时重发"},
    )
    assert posted.status_code == 200
    events = _parse_sse(posted.text)
    names = [name for name, _ in events]
    assert "done" in names
    assert "proposal" in names
    assert names.index("proposal") > names.index("done")
    proposal = next(data for name, data in events if name == "proposal")
    assert proposal["status"] == "proposed"
    assert proposal["decided"]
    assert proposal["pending"] == []

    detail = client.get(f"/api/v1/threads/{thread_id}").json()
    deltas = [m for m in detail["messages"] if m["role"] == "delta"]
    assert len(deltas) == 1
    assert deltas[0]["id"] == proposal["message_id"]
    body = json.loads(deltas[0]["content"])
    assert body["status"] == "proposed"
    assert body["decided"][0]["text"]


def test_unattached_thread_has_no_proposal(client: TestClient) -> None:
    thread_id = client.post("/api/v1/threads", json={}).json()["id"]
    posted = client.post(
        f"/api/v1/threads/{thread_id}/messages",
        json={"content": "随便聊一句"},
    )
    assert posted.status_code == 200
    names = [name for name, _ in _parse_sse(posted.text)]
    assert "done" in names
    assert "proposal" not in names
    detail = client.get(f"/api/v1/threads/{thread_id}").json()
    assert all(m["role"] != "delta" for m in detail["messages"])


def test_load_history_excludes_delta(db_session) -> None:
    from app.api.v1.threads import _load_history
    from app.models.thread import Thread, ThreadMessage, ThreadMessageRole
    from datetime import datetime, timezone

    thread = Thread(title="t", picked=[])
    db_session.add(thread)
    db_session.flush()
    db_session.add_all(
        [
            ThreadMessage(
                thread_id=thread.id,
                role=ThreadMessageRole.user,
                content="u",
                created_at=datetime.now(timezone.utc),
            ),
            ThreadMessage(
                thread_id=thread.id,
                role=ThreadMessageRole.assistant,
                content="a",
                created_at=datetime.now(timezone.utc),
            ),
            ThreadMessage(
                thread_id=thread.id,
                role=ThreadMessageRole.delta,
                content='{"decided":[],"pending":[],"status":"proposed"}',
                created_at=datetime.now(timezone.utc),
            ),
        ]
    )
    db_session.commit()
    history = _load_history(db_session, thread.id)
    assert [m["role"] for m in history] == ["user", "assistant"]
