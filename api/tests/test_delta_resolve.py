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


def _attached_with_proposal(
    client: TestClient,
) -> tuple[str, str, str, list[str]]:
    thread_id = client.post("/api/v1/threads", json={"title": "改结论"}).json()["id"]
    client.patch(f"/api/v1/threads/{thread_id}", json={"picked": ["点A"]})
    need_id = client.post(
        f"/api/v1/threads/{thread_id}/attach-need",
        json={"biz_code": "main_app"},
    ).json()["need_id"]
    posted = client.post(
        f"/api/v1/threads/{thread_id}/messages",
        json={"content": "把超时改成 60 秒"},
    )
    proposal = next(data for name, data in _parse_sse(posted.text) if name == "proposal")
    decided_texts = [row["text"] for row in proposal["decided"]]
    return thread_id, need_id, proposal["message_id"], decided_texts


def test_accept_delta_updates_decision_and_message(client: TestClient) -> None:
    thread_id, need_id, mid, proposal_texts = _attached_with_proposal(client)
    assert proposal_texts
    res = client.post(f"/api/v1/threads/{thread_id}/messages/{mid}/accept-delta")
    assert res.status_code == 200
    decision = res.json()
    texts = [row["text"] for row in decision["decided"]]
    for text in proposal_texts:
        assert text in texts

    detail = client.get(f"/api/v1/threads/{thread_id}").json()
    msg = next(m for m in detail["messages"] if m["id"] == mid)
    assert json.loads(msg["content"])["status"] == "accepted"

    stored = client.get(f"/api/v1/needs/{need_id}/decision").json()
    assert stored["revision"] >= 1


def test_reject_delta_updates_rejected(client: TestClient) -> None:
    thread_id, need_id, mid, proposal_texts = _attached_with_proposal(client)
    assert proposal_texts
    before = client.get(f"/api/v1/needs/{need_id}/decision").json()
    before_decided = {row["text"] for row in before["decided"]}

    res = client.post(f"/api/v1/threads/{thread_id}/messages/{mid}/reject-delta")
    assert res.status_code == 200
    body = res.json()
    rejected_texts = [row["text"] for row in body["rejected"]]
    after_decided = {row["text"] for row in body["decided"]}
    for text in proposal_texts:
        assert text in rejected_texts
        assert text not in (after_decided - before_decided)

    msg = next(
        m
        for m in client.get(f"/api/v1/threads/{thread_id}").json()["messages"]
        if m["id"] == mid
    )
    assert json.loads(msg["content"])["status"] == "rejected"


def test_accept_twice_conflict(client: TestClient) -> None:
    thread_id, _, mid, _ = _attached_with_proposal(client)
    assert (
        client.post(f"/api/v1/threads/{thread_id}/messages/{mid}/accept-delta").status_code
        == 200
    )
    second = client.post(f"/api/v1/threads/{thread_id}/messages/{mid}/accept-delta")
    assert second.status_code == 409
    assert second.json()["detail"] == "ALREADY_RESOLVED"


def test_accept_assistant_message_not_delta(client: TestClient) -> None:
    thread_id, _, _, _ = _attached_with_proposal(client)
    detail = client.get(f"/api/v1/threads/{thread_id}").json()
    assistant = next(m for m in detail["messages"] if m["role"] == "assistant")
    res = client.post(
        f"/api/v1/threads/{thread_id}/messages/{assistant['id']}/accept-delta"
    )
    assert res.status_code == 400
    assert res.json()["detail"] == "NOT_DELTA"
