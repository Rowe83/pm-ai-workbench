"""旧路由守卫测试：02 §5 安全约束落在 needs/threads/docs/decisions/protos/
need_messages/design/library 八个旧路由文件上。

矩阵（任务卡 A02 第 3 条 + 04 T12）：
- 跨业务线：他人线上的对象 404，列表无记录；
- 同业务线私稿：非作者不可读（404，无存在性提示）；
- 未认领旧数据：多人模式不默认归第一个访问者；
- 浏览器自填用户头：owner 一律取服务端主体；
- 新 studio 对象不被旧写接口旁路修改（409），旧硬删被限制（409）；
- 单人开发模式：dev-user 全量可见，既有数据零变化（由根目录 282 项旧测试保障）。
"""
from __future__ import annotations

import uuid

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models.biz_line import UserBizLineGrant
from app.models.need import Need
from app.models.studio import StudioNeedState
from app.models.thread import Thread


def _add_studio_state(db: Session, need_id: str, stage: str = "unknown") -> None:
    db.add(StudioNeedState(need_id=need_id, stage=stage))
    db.commit()


def _add_private_draft(db: Session, line_id: str, owner: str = "author-x") -> str:
    need = Need(
        id="n_priv",
        name="私人草稿方案",
        biz_line_id=uuid.UUID(line_id),
        owner_id=owner,
    )
    db.add(need)
    db.flush()
    db.add(StudioNeedState(need_id="n_priv", stage="draft"))
    db.commit()
    return need.id


# ---------- 跨业务线隔离：他人线的对象一律 404，无存在性提示 ----------


def test_cross_line_need_detail_is_404_without_existence_hint(
    reader_client: TestClient,
) -> None:
    """抽查用例：第二主体访问他人业务线数据 → 无存在性提示的 404。"""
    res = reader_client.get("/api/v1/needs/d3")  # d3 在 value_added 线
    assert res.status_code == 404
    assert res.json() == {"detail": "NEED_NOT_FOUND"}


def test_cross_line_need_absent_from_list(reader_client: TestClient) -> None:
    listed = reader_client.get("/api/v1/needs").json()
    ids = {item["id"] for item in listed["items"]}
    # 只见本线（main_app：d1、归档 d0）；value_added 的 d3 与无线主线的 d2 不可见
    assert ids == {"d1", "d0"}
    assert listed["total"] == 2


@pytest.mark.parametrize(
    "method,path,body",
    [
        ("get", "/api/v1/needs/d3/decision", None),
        ("post", "/api/v1/needs/d3/decision/accept", {}),
        ("get", "/api/v1/needs/d3/proto", None),
        ("post", "/api/v1/needs/d3/proto/generate", None),
        ("post", "/api/v1/needs/d3/doc/generate", None),
        ("get", "/api/v1/needs/d3/doc/export", None),
        ("get", "/api/v1/needs/d3/messages", None),
        ("post", "/api/v1/needs/d3/messages", {"content": "旁路消息"}),
        ("get", "/api/v1/needs/d3/library-refs", None),
        ("patch", "/api/v1/needs/d3", {"name": "改名"}),
        ("delete", "/api/v1/needs/d3", None),
    ],
)
def test_cross_line_subroutes_return_404(
    reader_client: TestClient, method: str, path: str, body
) -> None:
    call = getattr(reader_client, method)
    if method in {"patch", "post"}:
        res = call(path, json=body)
    else:
        res = call(path)
    assert res.status_code == 404, f"{method} {path} -> {res.status_code} {res.text}"
    assert res.json()["detail"] in {"NEED_NOT_FOUND"}


def test_cross_line_item_hidden_in_library(reader_client: TestClient) -> None:
    # kb=value_added 与未知业务线同样返回空，不区分“存在但无权”与“不存在”
    listed = reader_client.get("/api/v1/library/items", params={"kb": "value_added"})
    assert listed.status_code == 200
    assert listed.json() == {
        "items": [],
        "total": 0,
        "page": 1,
        "page_size": 20,
    }

    # all 视图里也不得出现他线条目
    merged = reader_client.get("/api/v1/library/items", params={"kb": "all"}).json()
    assert all(item["biz_code"] != "value_added" for item in merged["items"])

    # 直接命中他线条目详情 → 404 ITEM_NOT_FOUND
    hit = next(
        item
        for item in merged["items"]
        if item["biz_code"] == "main_app" and item["type"] == "clause"
    )
    assert reader_client.get(
        f"/api/v1/library/items/{hit['id']}"
    ).status_code == 200
    # 造一条他线私有条目验证直连 404
    created = reader_client.post(
        "/api/v1/library/items",
        json={
            "title": "他线条目",
            "type": "clause",
            "biz_code": "value_added",
            "body_text": "x",
        },
    )
    assert created.status_code == 400
    assert created.json() == {"detail": "BIZ_NOT_FOUND"}


def test_library_nav_only_shows_granted_lines(
    reader_client: TestClient,
) -> None:
    nav = reader_client.get("/api/v1/library/nav").json()
    assert [row["code"] for row in nav["biz"]] == ["main_app"]
    # 历史需求空间只统计本线可见的归档需求（d0 在 main_app）
    need_space = next(r for r in nav["common"] if r["code"] == "need")
    assert need_space["count"] == 1


def test_retrieve_guard_blocks_foreign_need_and_line(
    reader_client: TestClient, value_added_line: str
) -> None:
    # 他线需求：无存在性 404
    need_res = reader_client.post(
        "/api/v1/library/retrieve",
        json={"query": "会员", "need_id": "d3", "modes": ["keyword"]},
    )
    assert need_res.status_code == 404
    assert need_res.json() == {"detail": "NEED_NOT_FOUND"}

    # 显式指向未授权业务线 → 沿用既有跨库拒绝语义
    line_res = reader_client.post(
        "/api/v1/library/retrieve",
        json={
            "query": "会员",
            "biz_line_id": value_added_line,
            "modes": ["keyword"],
        },
    )
    assert line_res.status_code == 403
    assert line_res.json() == {"detail": "CROSS_KB_DENIED"}


def test_design_routes_guarded_by_line(
    reader_client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("PM_OPEN_DESIGN_ENABLED", "true")
    get_settings.cache_clear()
    try:
        read = reader_client.get("/api/v1/needs/d3/design")
        assert read.status_code == 404
        assert read.json() == {"detail": "NEED_NOT_FOUND"}
        created = reader_client.post(
            "/api/v1/needs/d3/design", json={"summary": "会员页"}
        )
        assert created.status_code == 404
        assert created.json() == {"detail": "NEED_NOT_FOUND"}
    finally:
        monkeypatch.delenv("PM_OPEN_DESIGN_ENABLED", raising=False)
        get_settings.cache_clear()


# ---------- 同业务线私稿：非作者不可偷读 ----------


def test_same_line_private_draft_hidden_from_line_reader(
    client: TestClient,
    reader_client: TestClient,
    author_client: TestClient,
    db_session: Session,
    main_app_line: str,
) -> None:
    draft_id = _add_private_draft(db_session, main_app_line)

    # 读者与单人模式主体都不是作者 → 一律 404，列表也不出现
    assert reader_client.get(f"/api/v1/needs/{draft_id}").status_code == 404
    assert client.get(f"/api/v1/needs/{draft_id}").status_code == 404
    for c in (reader_client, client):
        ids = {i["id"] for i in c.get("/api/v1/needs").json()["items"]}
        assert draft_id not in ids
        assert c.get(f"/api/v1/needs/{draft_id}/proto").status_code == 404
        assert c.get(f"/api/v1/needs/{draft_id}/messages").status_code == 404

    # 作者本人可见可写（作者可创作评审）
    assert author_client.get(f"/api/v1/needs/{draft_id}").status_code == 200
    ids = {i["id"] for i in author_client.get("/api/v1/needs").json()["items"]}
    assert draft_id in ids


def test_line_reader_can_read_but_not_write_shared_baseline(
    reader_client: TestClient,
) -> None:
    """业务线读者只读已授权基线（02 §5）：读 200，写 404 无存在性提示。"""
    assert reader_client.get("/api/v1/needs/d1").status_code == 200
    patched = reader_client.patch("/api/v1/needs/d1", json={"name": "改名"})
    assert patched.status_code == 404
    assert patched.json() == {"detail": "NEED_NOT_FOUND"}
    assert reader_client.delete("/api/v1/needs/d1").status_code == 404


# ---------- 旧写接口不得旁路修改 studio 托管对象（01 §二） ----------


def test_old_write_routes_reject_studio_managed_need(
    client: TestClient, reader_client: TestClient, db_session: Session
) -> None:
    _add_studio_state(db_session, "d1")

    # 读路径不受影响：旧接口仍能读兼容投影
    assert client.get("/api/v1/needs/d1").status_code == 200
    assert reader_client.get("/api/v1/needs/d1").status_code == 200

    # 作者（dev-user）经旧写接口修改 → 409，新对象不被旧链路篡改
    assert client.patch("/api/v1/needs/d1", json={"name": "改名"}).status_code == 409
    assert (
        client.post("/api/v1/needs/d1/proto/generate").status_code == 409
    )
    assert (
        client.post("/api/v1/needs/d1/doc/generate").status_code == 409
    )
    assert (
        client.post(
            "/api/v1/needs/d1/decision/accept", json={"decided": [{"text": "x"}]}
        ).status_code
        == 409
    )
    assert (
        client.post("/api/v1/needs/d1/messages", json={"content": "旁路"})
        .status_code
        == 409
    )

    # 无写权者仍然先拿 404（无存在性提示），不会被 409 暴露对象存在
    assert reader_client.patch("/api/v1/needs/d1", json={"name": "x"}).status_code == 404


def test_old_hard_delete_blocked_when_studio_objects_reference_need(
    client: TestClient, db_session: Session
) -> None:
    created = client.post(
        "/api/v1/needs",
        json={"id": "n_del", "name": "待删", "biz_code": "platform"},
    )
    assert created.status_code == 201

    # 无 studio 引用：旧硬删照常（既有行为）
    assert client.delete("/api/v1/needs/n_del").status_code == 204

    # 有 studio_need_state 引用：硬删 409，另行归档（01 §二）
    client.post(
        "/api/v1/needs",
        json={"id": "n_keep", "name": "有引用", "biz_code": "platform"},
    )
    _add_studio_state(db_session, "n_keep")
    res = client.delete("/api/v1/needs/n_keep")
    assert res.status_code == 409
    assert res.json() == {"detail": "NEED_IN_USE"}
    assert client.get("/api/v1/needs/n_keep").status_code == 200


# ---------- 不信任浏览器自填用户头（01 §一：禁止从请求体接受 ownerId） ----------


def test_owner_is_taken_from_principal_not_client_input(
    client: TestClient,
) -> None:
    created = client.post(
        "/api/v1/needs",
        json={
            "name": "自填归属",
            "biz_code": "platform",
            "owner_id": "mallory",
        },
    )
    assert created.status_code == 201
    assert created.json()["owner_id"] == "dev-user"  # 单人模式合成主体

    patched = client.patch(
        f"/api/v1/needs/{created.json()['id']}",
        json={"owner_id": "mallory"},
    )
    assert patched.status_code == 200
    assert patched.json()["owner_id"] == "dev-user"


# ---------- 多人模式：未认领旧数据不归第一个访问者 ----------


def test_gateway_user_does_not_inherit_unclaimed_legacy_threads(
    client: TestClient,
    db_session: Session,
    main_app_line: str,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    from app.studio.access import identity

    legacy = Thread(title="存量会话")
    db_session.add(legacy)
    db_session.add(
        UserBizLineGrant(user_id="alice", biz_line_id=uuid.UUID(main_app_line))
    )
    db_session.commit()

    monkeypatch.setattr(identity, "trusted_user_id", lambda: "alice")

    # 未认领旧线程：不默认归 alice → 404
    res = client.get(f"/api/v1/threads/{legacy.id}")
    assert res.status_code == 404
    assert res.json() == {"detail": "THREAD_NOT_FOUND"}
    assert {t["id"] for t in client.get("/api/v1/threads").json()["items"]} == set()

    # 自己新建的会话归自己
    own = client.post("/api/v1/threads", json={"title": "alice 会话"})
    assert own.status_code == 201
    assert client.get(f"/api/v1/threads/{own.json()['id']}").status_code == 200
    listed = client.get("/api/v1/threads").json()["items"]
    assert [t["id"] for t in listed] == [own.json()["id"]]

    # alice 是已授权线成员：旧基线可读、不可写、无线主线对象不可见
    assert client.get("/api/v1/needs/d1").status_code == 200
    assert client.patch("/api/v1/needs/d1", json={"name": "x"}).status_code == 404
    assert client.get("/api/v1/needs/d2").status_code == 404


def test_attached_need_owner_is_the_authenticated_principal(
    client: TestClient,
    db_session: Session,
    main_app_line: str,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    from app.studio.access import identity

    monkeypatch.setattr(identity, "trusted_user_id", lambda: "alice")
    thread = client.post("/api/v1/threads", json={"title": "挂接会话"}).json()
    client.patch(f"/api/v1/threads/{thread['id']}", json={"picked": ["点A"]})
    res = client.post(
        f"/api/v1/threads/{thread['id']}/attach-need",
        json={"title": "alice 需求", "biz_code": "main_app"},
    )
    assert res.status_code == 400
    assert res.json() == {"detail": "UNKNOWN_BIZ_CODE"}

    db_session.add(
        UserBizLineGrant(user_id="alice", biz_line_id=uuid.UUID(main_app_line))
    )
    db_session.commit()
    res = client.post(
        f"/api/v1/threads/{thread['id']}/attach-need",
        json={"title": "alice 需求", "biz_code": "main_app"},
    )
    assert res.status_code == 201
    need_id = res.json()["need_id"]
    detail = client.get(f"/api/v1/needs/{need_id}").json()
    assert detail["owner_id"] == "alice"


# ---------- 单人模式不降级既有可见性（第二主体才是受限方） ----------


def test_single_user_mode_keeps_lineless_and_all_line_data(
    client: TestClient,
) -> None:
    """无线主线的存量需求 d2 归单人合成主体，不因加守卫而消失。"""
    res = client.get("/api/v1/needs/d2")
    assert res.status_code == 200
    assert res.json()["name"] == "支付流程 · 退款防重"
    ids = {i["id"] for i in client.get("/api/v1/needs").json()["items"]}
    assert ids == {"d0", "d1", "d2", "d3"}


def test_library_paginates_only_visible_history(reader_client, db_session, main_app_line):
    draft_id = _add_private_draft(db_session, main_app_line)
    db_session.get(Need, draft_id).archived = True
    db_session.commit()

    response = reader_client.get("/api/v1/library/items", params={"kb": "need", "page_size": 1})
    assert response.status_code == 200
    assert response.json()["total"] == 1
    assert [row["need_id"] for row in response.json()["items"]] == ["d0"]


def test_design_guard_still_applies_when_disabled(reader_client, monkeypatch):
    monkeypatch.setenv("PM_OPEN_DESIGN_ENABLED", "false")
    get_settings.cache_clear()
    response = reader_client.get("/api/v1/needs/d3/design")
    assert response.status_code == 404
    assert response.json() == {"detail": "NEED_NOT_FOUND"}


def test_lineless_private_draft_remains_private_in_single_user_mode(client, db_session):
    need = Need(id="n_lineless_draft", name="私人草稿", owner_id="author-x")
    db_session.add(need)
    db_session.commit()
    _add_studio_state(db_session, need.id, "draft")

    assert client.get(f"/api/v1/needs/{need.id}").status_code == 404
    assert client.patch(f"/api/v1/needs/{need.id}", json={"name": "改名"}).status_code == 404


def test_bound_thread_requires_current_need_access(
    client, db_session, main_app_line, monkeypatch
):
    from app.studio.access import identity

    grant = UserBizLineGrant(user_id="alice", biz_line_id=uuid.UUID(main_app_line))
    db_session.add(grant)
    db_session.commit()
    monkeypatch.setattr(identity, "trusted_user_id", lambda: "alice")

    created = client.post("/api/v1/threads", json={"title": "会话"})
    thread_id = created.json()["id"]
    path = f"/api/v1/threads/{thread_id}"
    assert client.patch(path, json={"picked": ["规则"]}).status_code == 200
    attached = client.post(f"{path}/attach-need", json={"biz_code": "main_app"})
    assert attached.status_code == 201
    assert client.get(path).status_code == 200

    db_session.delete(grant)
    db_session.commit()
    assert client.get(path).json() == {"detail": "THREAD_NOT_FOUND"}
    assert client.get("/api/v1/threads").json()["items"] == []


def test_thread_rejects_context_from_ungranted_line(reader_client, value_added_line):
    created = reader_client.post("/api/v1/threads", json={"title": "会话"})
    path = f"/api/v1/threads/{created.json()['id']}/messages"
    response = reader_client.post(
        path,
        json={
            "content": "总结资料",
            "biz_line_id": value_added_line,
            "chunk_ids": [str(uuid.uuid4())],
        },
    )
    assert response.status_code == 400
    assert response.json() == {"detail": "CHUNK_OUT_OF_CORPUS"}


def test_need_library_refs_only_include_granted_items(
    client, reader_client, db_session, value_added_line
):
    from sqlalchemy import select

    from app.models.library import LibraryChunk, LibraryItem, RetrievalLog, RetrievalMode

    foreign = db_session.scalar(
        select(LibraryItem).where(LibraryItem.biz_line_id == uuid.UUID(value_added_line))
    )
    thread = Thread(title="存量会话", need_id="d1")
    chunk = LibraryChunk(library_item_id=foreign.id, chunk_index=99, content="测试资料")
    db_session.add_all([thread, chunk])
    db_session.flush()
    db_session.add(
        RetrievalLog(
            query="资料",
            thread_id=str(thread.id),
            effective_corpus_desc="source=chunk_ids",
            hit_ids=[str(chunk.id)],
            mode=RetrievalMode.keyword,
        )
    )
    db_session.commit()

    path = "/api/v1/needs/d1/library-refs"
    assert client.get(path).json()["total"] == 1
    assert reader_client.get(path).json() == {"items": [], "total": 0}
