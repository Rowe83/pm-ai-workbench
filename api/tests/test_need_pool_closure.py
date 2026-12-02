from __future__ import annotations

from fastapi.testclient import TestClient


def test_list_needs_includes_source_thread(client: TestClient) -> None:
    thread_id = client.post("/api/v1/threads", json={"title": "退款流程?"}).json()["id"]
    client.patch(f"/api/v1/threads/{thread_id}", json={"picked": ["点A"]})
    need_id = client.post(
        f"/api/v1/threads/{thread_id}/attach-need",
        json={"title": "退款", "biz_code": "main_app"},
    ).json()["need_id"]
    res = client.get("/api/v1/needs")
    assert res.status_code == 200
    item = next(i for i in res.json()["items"] if i["id"] == need_id)
    assert item["source_thread_id"] == thread_id
    assert "退款" in (item["source_thread_title"] or "")
