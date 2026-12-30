from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.inbox import InboxItem
from app.seed.inbox_items import seed_inbox_items


def test_inbox_create_tag_promote(client: TestClient) -> None:
    created = client.post("/api/v1/inbox", json={"title": "登录验证码收不到"})
    assert created.status_code == 201
    item_id = created.json()["id"]

    tagged = client.post(f"/api/v1/inbox/{item_id}/tag")
    assert tagged.status_code == 200
    assert tagged.json()["tag"] != ""
    assert "R" in tagged.json()["rice"]

    listed = client.get("/api/v1/inbox")
    assert listed.status_code == 200
    assert listed.json()["total"] >= 1
    assert "duplicate_hint_count" in listed.json()

    promoted = client.post(f"/api/v1/inbox/{item_id}/promote")
    assert promoted.status_code == 200
    need_id = promoted.json()["need_id"]
    assert client.get(f"/api/v1/needs/{need_id}").status_code == 200
    assert all(row["id"] != item_id for row in client.get("/api/v1/inbox").json()["items"])


def test_inbox_create_defaults_and_rejects_empty_title(client: TestClient) -> None:
    empty = client.post("/api/v1/inbox", json={"title": "   "})
    assert empty.status_code == 400
    assert empty.json()["detail"]

    created = client.post("/api/v1/inbox", json={"title": " 夜间批量导出 "})
    assert created.status_code == 201
    body = created.json()
    assert body["title"] == "夜间批量导出"
    assert body["source"] == "手动录入"
    assert body["tag"] == "待打标"
    assert body["rice"] == "R - · I - · C - · E -"


def test_inbox_missing_item_returns_404(client: TestClient) -> None:
    tagged = client.post("/api/v1/inbox/missing/tag")
    assert tagged.status_code == 404
    assert tagged.json()["detail"]

    rice = client.post("/api/v1/inbox/missing/rice")
    assert rice.status_code == 404

    promoted = client.post("/api/v1/inbox/missing/promote")
    assert promoted.status_code == 404


def test_inbox_tag_fills_placeholder_rice(client: TestClient) -> None:
    created = client.post("/api/v1/inbox", json={"title": "导出报表支持 CSV"})
    item_id = created.json()["id"]
    tagged = client.post(f"/api/v1/inbox/{item_id}/tag")
    assert tagged.status_code == 200
    assert tagged.json()["tag"] == "已打标"
    assert tagged.json()["rice"] == "R 5 · I 5 · C 5 · E 5"


def test_inbox_rice_recalculates_tagged_business_item(
    client: TestClient, db_session: Session
) -> None:
    db_session.add(
        InboxItem(
            id="in9",
            title="会员权益页希望加对比",
            source="用户访谈 2026-09",
            tag="增长",
            rice="R 5 · I 4 · C 6 · E 5",
        )
    )
    db_session.commit()

    recalculated = client.post("/api/v1/inbox/in9/rice")
    assert recalculated.status_code == 200
    assert recalculated.json()["rice"] == "R 9 · I 8 · C 4 · E 2"


def test_inbox_duplicate_hint_count(client: TestClient) -> None:
    client.post("/api/v1/inbox", json={"title": "登录验证码收不到"})
    client.post("/api/v1/inbox", json={"title": "登录验证码 收不到"})
    client.post("/api/v1/inbox", json={"title": "导出报表支持 CSV"})

    listed = client.get("/api/v1/inbox")
    assert listed.status_code == 200
    assert listed.json()["duplicate_hint_count"] == 2


def test_seed_inbox_items_only_when_empty(db_session: Session) -> None:
    assert db_session.scalar(select(InboxItem.id).limit(1)) is None
    created = seed_inbox_items(db_session)
    assert created == 4
    rows = list(db_session.scalars(select(InboxItem).order_by(InboxItem.id)).all())
    assert [row.id for row in rows] == ["in1", "in2", "in3", "in4"]
    assert rows[0].title == "登录验证码收不到"
    assert rows[0].source == "产品-需求群 · 张研发"
    assert rows[0].tag == "体验"
    assert rows[0].rice == "R 8 · I 6 · C 5 · E 3"

    again = seed_inbox_items(db_session)
    assert again == 0
    assert db_session.scalar(select(InboxItem.id).limit(1)) is not None
    assert len(list(db_session.scalars(select(InboxItem)).all())) == 4
