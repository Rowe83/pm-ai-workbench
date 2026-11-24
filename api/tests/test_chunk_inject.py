from __future__ import annotations

import json
import uuid
from typing import Any, Dict, List, Tuple

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.agents import gateway as gateway_mod
from app.agents.think_agent import ThinkAgent
from app.config import get_settings
from app.knowledge.indexing import reindex_library_item
from app.models.biz_line import BizLine
from app.models.library import LibraryChunk, LibraryItem, RetrievalLog, RetrievalMode
from app.services.chunk_inject import (
    ChunkOutOfCorpus,
    first_biz_line_id,
    format_context_block,
    load_context_block,
)


@pytest.fixture(autouse=True)
def _force_stub_gateway(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("PM_AI_GATEWAY_MODE", "stub")
    get_settings.cache_clear()
    gateway_mod.get_ai_gateway.cache_clear()
    yield
    get_settings.cache_clear()
    gateway_mod.get_ai_gateway.cache_clear()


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


def _main_app_chunk(db_session: Session) -> LibraryChunk:
    item = db_session.scalars(
        select(LibraryItem).where(
            or_(
                LibraryItem.title.ilike("%验证码%"),
                LibraryItem.snippet.ilike("%验证码%"),
            )
        )
    ).first()
    assert item is not None
    item.body_text = (
        "# 验证码\n\n单号码频控 10 次/日，超限返回 INJECT_TOKEN_AAA。\n"
    )
    db_session.commit()
    reindex_library_item(db_session, item.id)
    chunk = db_session.scalars(
        select(LibraryChunk).where(LibraryChunk.library_item_id == item.id)
    ).first()
    assert chunk is not None
    return chunk


def test_format_context_block_caps_and_header() -> None:
    block = format_context_block(
        [
            {
                "title": "T",
                "heading_path": ["A", "B"],
                "content": "x" * 5000,
            }
        ]
    )
    assert block.startswith("## 参考资料")
    assert "T" in block
    assert "A > B" in block
    assert len(block) <= 8500
    assert "x" * 2000 in block
    assert "x" * 2001 not in block

    huge = format_context_block(
        [
            {"title": f"T{index}", "heading_path": ["A"], "content": "y" * 2000}
            for index in range(10)
        ]
    )
    assert huge.startswith("## 参考资料")
    assert len(huge) <= 8000
    assert "T0" in huge
    assert "T9" not in huge


def test_load_rejects_missing_chunk(db_session: Session) -> None:
    biz = db_session.scalars(
        select(BizLine).order_by(BizLine.sort_order.asc(), BizLine.code.asc())
    ).first()
    assert biz is not None
    with pytest.raises(ChunkOutOfCorpus):
        load_context_block(
            db_session,
            chunk_ids=[uuid.uuid4()],
            biz_line_id=biz.id,
        )


def test_message_with_chunk_ids_injects_and_logs(
    client: TestClient, db_session: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    chunk = _main_app_chunk(db_session)
    captured: List[List[Dict[str, str]]] = []
    real_build = ThinkAgent.build_messages

    def _spy(history, user_text, context_block=None):
        msgs = real_build(history, user_text, context_block=context_block)
        captured.append(msgs)
        return msgs

    monkeypatch.setattr(ThinkAgent, "build_messages", staticmethod(_spy))

    thread_id = client.post("/api/v1/threads", json={"title": "注入"}).json()["id"]
    # Seeded 验证码 item is on main_app. A thread with no need resolves to the
    # first biz line (intensive), which would correctly reject this chunk.
    from app.models.thread import Thread

    thread = db_session.get(Thread, uuid.UUID(thread_id))
    assert thread is not None
    thread.need_id = "d1"
    db_session.commit()

    posted = client.post(
        f"/api/v1/threads/{thread_id}/messages",
        json={
            "content": "频控怎么定？",
            "chunk_ids": [str(chunk.id)],
            "retrieve_query": "验证码频控",
        },
    )
    assert posted.status_code == 200
    names = [n for n, _ in _parse_sse(posted.text)]
    assert "done" in names
    assert captured
    roles = [m["role"] for m in captured[0]]
    assert roles.count("system") >= 2
    assert any("INJECT_TOKEN_AAA" in m["content"] for m in captured[0] if m["role"] == "system")

    logs = list(
        db_session.scalars(
            select(RetrievalLog).where(RetrievalLog.thread_id == thread_id)
        )
    )
    assert len(logs) >= 1
    log = logs[-1]
    assert log.query == "验证码频控"
    assert log.mode == RetrievalMode.keyword
    assert log.effective_corpus_desc and "source=chunk_ids" in log.effective_corpus_desc
    assert str(chunk.id) in (log.hit_ids or [])


def test_unattached_thread_rejects_chunk_outside_default_biz(
    client: TestClient, db_session: Session
) -> None:
    chunk = _main_app_chunk(db_session)
    item = db_session.get(LibraryItem, chunk.library_item_id)
    assert item is not None
    default_biz = first_biz_line_id(db_session)
    assert default_biz is not None
    assert item.biz_line_id != default_biz

    thread_id = client.post("/api/v1/threads", json={}).json()["id"]
    before_count = len(client.get(f"/api/v1/threads/{thread_id}").json()["messages"])
    posted = client.post(
        f"/api/v1/threads/{thread_id}/messages",
        json={"content": "应失败", "chunk_ids": [str(chunk.id)]},
    )
    assert posted.status_code == 400
    assert posted.json()["detail"] == "CHUNK_OUT_OF_CORPUS"
    after_count = len(client.get(f"/api/v1/threads/{thread_id}").json()["messages"])
    assert after_count == before_count


def test_default_biz_blank_query_injects_selected_chunks(
    client: TestClient, db_session: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    chunk = _main_app_chunk(db_session)
    item = db_session.get(LibraryItem, chunk.library_item_id)
    assert item is not None
    default_biz = first_biz_line_id(db_session)
    assert default_biz is not None
    item.biz_line_id = default_biz
    db_session.commit()

    captured: List[Any] = []
    real_build = ThinkAgent.build_messages

    def _spy(history, user_text, context_block=None):
        captured.append(context_block)
        return real_build(history, user_text, context_block=context_block)

    monkeypatch.setattr(ThinkAgent, "build_messages", staticmethod(_spy))
    thread_id = client.post("/api/v1/threads", json={}).json()["id"]
    posted = client.post(
        f"/api/v1/threads/{thread_id}/messages",
        json={
            "content": "频控怎么定？",
            "chunk_ids": [str(chunk.id)],
            "retrieve_query": "  ",
        },
    )
    assert posted.status_code == 200
    assert captured and captured[0] and "INJECT_TOKEN_AAA" in captured[0]
    logs = list(
        db_session.scalars(
            select(RetrievalLog).where(RetrievalLog.thread_id == thread_id)
        )
    )
    assert logs
    assert logs[-1].query == "selected_chunks"
    assert logs[-1].effective_corpus_desc == f"source=chunk_ids;biz={default_biz}"


def test_empty_chunk_ids_skips_inject(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    captured: List[Any] = []
    real_build = ThinkAgent.build_messages

    def _spy(history, user_text, context_block=None):
        captured.append(context_block)
        return real_build(history, user_text, context_block=context_block)

    monkeypatch.setattr(ThinkAgent, "build_messages", staticmethod(_spy))
    thread_id = client.post("/api/v1/threads", json={}).json()["id"]
    posted = client.post(
        f"/api/v1/threads/{thread_id}/messages",
        json={"content": "随便聊聊", "chunk_ids": []},
    )
    assert posted.status_code == 200
    assert captured == [None]


def test_foreign_chunk_returns_400_without_user_row(
    client: TestClient, db_session: Session
) -> None:
    chunk = _main_app_chunk(db_session)
    # Attach thread to a need on a *different* biz than the chunk's item when possible;
    # if seeds share biz, forge by clearing item into another line.
    platform = db_session.scalar(select(BizLine).where(BizLine.code == "platform"))
    main = db_session.scalar(select(BizLine).where(BizLine.code == "main_app"))
    assert platform is not None and main is not None
    item = db_session.get(LibraryItem, chunk.library_item_id)
    assert item is not None
    # Ensure chunk's item is on platform
    item.biz_line_id = platform.id
    db_session.commit()

    # Create need on main_app and attach via API path used elsewhere, or set need on thread:
    from app.models.need import Need
    from app.models.thread import Thread

    need = Need(
        id="need-inject-foreign",
        name="异库",
        biz_line_id=main.id,
    )
    db_session.add(need)
    db_session.commit()

    thread_id = client.post("/api/v1/threads", json={}).json()["id"]
    thread = db_session.get(Thread, uuid.UUID(thread_id))
    assert thread is not None
    thread.need_id = need.id
    db_session.commit()

    before = client.get(f"/api/v1/threads/{thread_id}").json()
    before_count = len(before["messages"])

    posted = client.post(
        f"/api/v1/threads/{thread_id}/messages",
        json={"content": "应失败", "chunk_ids": [str(chunk.id)]},
    )
    assert posted.status_code == 400
    assert posted.json()["detail"] == "CHUNK_OUT_OF_CORPUS"

    after = client.get(f"/api/v1/threads/{thread_id}").json()
    assert len(after["messages"]) == before_count


def test_unattached_explicit_biz_line_id_injects(
    client: TestClient, db_session: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    chunk = _main_app_chunk(db_session)
    main = db_session.scalar(select(BizLine).where(BizLine.code == "main_app"))
    assert main is not None
    default_biz = first_biz_line_id(db_session)
    assert default_biz is not None
    assert main.id != default_biz

    captured: List[Any] = []
    real_build = ThinkAgent.build_messages

    def _spy(history, user_text, context_block=None):
        captured.append(context_block)
        return real_build(history, user_text, context_block=context_block)

    monkeypatch.setattr(ThinkAgent, "build_messages", staticmethod(_spy))
    thread_id = client.post("/api/v1/threads", json={}).json()["id"]
    posted = client.post(
        f"/api/v1/threads/{thread_id}/messages",
        json={
            "content": "主 App 频控？",
            "chunk_ids": [str(chunk.id)],
            "biz_line_id": str(main.id),
            "retrieve_query": "验证码",
        },
    )
    assert posted.status_code == 200
    assert captured and captured[0] and "INJECT_TOKEN_AAA" in captured[0]
