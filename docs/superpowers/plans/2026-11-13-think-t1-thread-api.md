# Think T1 Thread API + `/think` Wiring Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Persist solo Think threads and messages in Postgres/SQLite, expose `/api/v1/threads` CRUD (+ picked PATCH + post message with placeholder assistant), and wire `/think` UI off Mock writes onto the real API.

**Architecture:** New `threads` / `thread_messages` SQLAlchemy models + Alembic migration. FastAPI router mirrors existing `needs`/`decisions` style. Frontend adds `web/src/lib/think/*` client and rewires `think-workspace` to fetch/mutate via API. No ThinkAgent, no SSE, no attach-need in this plan.

**Tech Stack:** FastAPI · SQLAlchemy 2 · Alembic · Pydantic · pytest · Next.js · TypeScript · vitest

**Spec:** [`../specs/2026-11-13-think-t1-thread-api-design.md`](../specs/2026-11-13-think-t1-thread-api-design.md)

## Global Constraints

- P0 Think mode: **solo only**
- Do **not** call `AiGatewayAdapter.chat` / SSE (T2)
- Do **not** implement attach-need / Decision delta (T3) or library retrieve inject (T4)
- Placeholder assistant content **exactly**: `（占位）AI 回复将在 ThinkAgent（T2）接入后流式生成。`
- Front-end: no `any`; Tailwind + existing think components
- **Human Pass gate** (`.cursorrules` §5): after each task’s implementation + tests, **stop**; output file list / per-file notes / test method; **do not commit and do not start the next task until human Pass**; commit only after Pass
- This repo’s `git commit` may inject unsupported `--trailer` on old git — after Pass, use `git write-tree` + `git commit-tree` + `git update-ref` if needed

## File map

| Path | Responsibility |
|------|----------------|
| `api/alembic/versions/20261113_0007_threads.py` | `threads` + `thread_messages` |
| `api/app/models/thread.py` | `Thread`, `ThreadMessage`, enums |
| `api/app/models/__init__.py` | export models |
| `api/app/schemas/thread.py` | request/response schemas |
| `api/app/api/v1/threads.py` | routes |
| `api/app/api/v1/router.py` | include router |
| `api/tests/test_threads.py` | A1–A5 |
| `web/src/lib/think/types.ts` | API types |
| `web/src/lib/think/client.ts` | apiFetch wrappers |
| `web/src/lib/think/group.ts` | group threads by day (pure) |
| `web/src/lib/think/group.test.ts` | A6 |
| `web/src/lib/think/index.ts` | barrel |
| `web/src/components/think/think-workspace.tsx` | wire API |
| `web/src/components/think/*.tsx` | props adjustments if needed |
| `docs/superpowers/plans/2026-11-05-pm-ai-workbench-p0-pipeline.md` | note Wave T / T1 (in T1.3 docs step) |

---

### Task T1.1: Migration + models + schemas

**Files:**
- Create: `api/app/models/thread.py`
- Create: `api/app/schemas/thread.py`
- Create: `api/alembic/versions/20261113_0007_threads.py`
- Modify: `api/app/models/__init__.py`
- Test: `api/tests/test_thread_models.py` (smoke: create metadata / round-trip in session)

**Interfaces:**
- Produces:
  - Enums: `ThreadMode.solo`, `ThreadStatus.open|done`, `ThreadMessageRole.system|user|assistant`
  - `Thread(id, title, mode, status, need_id, picked, created_at, updated_at)`
  - `ThreadMessage(id, thread_id, role, content, created_at)`
  - Schemas: `ThreadCreate`, `ThreadPatch`, `ThreadSummaryOut`, `ThreadDetailOut`, `ThreadMessageOut`, `ThreadMessageCreate`, `ThreadListOut`

- [ ] **Step 1: Write failing model smoke test**

Create `api/tests/test_thread_models.py`:

```python
from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.thread import (
    Thread,
    ThreadMessage,
    ThreadMessageRole,
    ThreadMode,
    ThreadStatus,
)


def test_thread_and_message_persist(db_session: Session) -> None:
    thread = Thread(
        title="新对话",
        mode=ThreadMode.solo,
        status=ThreadStatus.open,
        picked=["点A"],
    )
    db_session.add(thread)
    db_session.flush()
    db_session.add(
        ThreadMessage(
            thread_id=thread.id,
            role=ThreadMessageRole.user,
            content="你好",
        )
    )
    db_session.commit()

    loaded = db_session.scalar(select(Thread).where(Thread.id == thread.id))
    assert loaded is not None
    assert loaded.mode == ThreadMode.solo
    assert loaded.picked == ["点A"]
    msgs = list(
        db_session.scalars(
            select(ThreadMessage).where(ThreadMessage.thread_id == thread.id)
        ).all()
    )
    assert len(msgs) == 1
    assert msgs[0].role == ThreadMessageRole.user
```

- [ ] **Step 2: Run — expect fail**

```bash
cd api && python -m pytest tests/test_thread_models.py -v
```

Expected: `ImportError` for `app.models.thread`.

- [ ] **Step 3: Implement model**

Create `api/app/models/thread.py` following `app/models/library.py` `_str_enum` pattern:

```python
from __future__ import annotations

import enum
import uuid
from datetime import datetime
from typing import List, Optional

from sqlalchemy import DateTime, Enum, ForeignKey, Index, String, Text, func
from sqlalchemy.dialects.postgresql import JSON
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy.types import Uuid
from sqlalchemy import JSON as SA_JSON

from app.db import Base


def _str_enum(enum_cls: type[enum.Enum], name: str) -> Enum:
    return Enum(
        enum_cls,
        name=name,
        native_enum=False,
        values_callable=lambda cls: [item.value for item in cls],
    )


class ThreadMode(str, enum.Enum):
    solo = "solo"


class ThreadStatus(str, enum.Enum):
    open = "open"
    done = "done"


class ThreadMessageRole(str, enum.Enum):
    system = "system"
    user = "user"
    assistant = "assistant"


class Thread(Base):
    __tablename__ = "threads"

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    title: Mapped[str] = mapped_column(String(256), nullable=False, default="新对话")
    mode: Mapped[ThreadMode] = mapped_column(
        _str_enum(ThreadMode, "thread_mode"),
        nullable=False,
        default=ThreadMode.solo,
    )
    status: Mapped[ThreadStatus] = mapped_column(
        _str_enum(ThreadStatus, "thread_status"),
        nullable=False,
        default=ThreadStatus.open,
    )
    need_id: Mapped[Optional[str]] = mapped_column(
        String(64),
        ForeignKey("needs.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    picked: Mapped[list] = mapped_column(SA_JSON, nullable=False, default=list)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )

    messages: Mapped[List["ThreadMessage"]] = relationship(
        back_populates="thread",
        cascade="all, delete-orphan",
        order_by="ThreadMessage.created_at",
    )


class ThreadMessage(Base):
    __tablename__ = "thread_messages"
    __table_args__ = (
        Index("ix_thread_messages_thread_created", "thread_id", "created_at"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    thread_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("threads.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    role: Mapped[ThreadMessageRole] = mapped_column(
        _str_enum(ThreadMessageRole, "thread_message_role"),
        nullable=False,
    )
    content: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    thread: Mapped["Thread"] = relationship(back_populates="messages")
```

Use `SA_JSON` for SQLite+Postgres (same as other JSON columns in repo). Drop unused `postgresql.JSON` import if not needed.

Export from `api/app/models/__init__.py`.

- [ ] **Step 4: Schemas**

Create `api/app/schemas/thread.py`:

```python
from __future__ import annotations

import uuid
from datetime import datetime
from typing import List, Optional

from pydantic import BaseModel, ConfigDict, Field


class ThreadCreate(BaseModel):
    title: Optional[str] = None


class ThreadPatch(BaseModel):
    title: Optional[str] = None
    picked: Optional[List[str]] = None


class ThreadMessageCreate(BaseModel):
    content: str


class ThreadMessageOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    role: str
    content: str
    created_at: datetime


class ThreadSummaryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    title: str
    mode: str
    status: str
    need_id: Optional[str] = None
    picked: List[str] = Field(default_factory=list)
    updated_at: datetime


class ThreadDetailOut(ThreadSummaryOut):
    messages: List[ThreadMessageOut] = Field(default_factory=list)
    created_at: datetime


class ThreadListOut(BaseModel):
    items: List[ThreadSummaryOut]
    total: int
```

- [ ] **Step 5: Alembic migration `20261113_0007`**

`down_revision = "20261111_0006"`. Create `threads` and `thread_messages` with string enums (native_enum=False style via `sa.String` + check optional, or `sa.Enum(..., native_enum=False)` matching prior migrations). Include FK `need_id → needs.id` SET NULL, cascade delete messages.

- [ ] **Step 6: Run model test**

```bash
cd api && python -m pytest tests/test_thread_models.py -q
```

Expected: PASS (conftest `Base.metadata.create_all` picks up new models).

- [ ] **Step 7: Stop for human Pass**（改动文件列表 + 测试方法；**Pass 后再 commit**）

Suggested commit message after Pass:

```bash
git add api/app/models/thread.py api/app/models/__init__.py api/app/schemas/thread.py \
  api/alembic/versions/20261113_0007_threads.py api/tests/test_thread_models.py
# commit: feat(api): add threads and thread_messages models
```

---

### Task T1.2: Threads HTTP API + pytest A1–A5

**Files:**
- Create: `api/app/api/v1/threads.py`
- Modify: `api/app/api/v1/router.py`
- Create: `api/tests/test_threads.py`

**Interfaces:**
- Consumes: models + schemas from T1.1
- Produces: routes under `/api/v1/threads`
- Constant: `PLACEHOLDER_ASSISTANT = "（占位）AI 回复将在 ThinkAgent（T2）接入后流式生成。"`

- [ ] **Step 1: Write failing API tests**

Create `api/tests/test_threads.py`:

```python
from __future__ import annotations

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session


PLACEHOLDER = "（占位）AI 回复将在 ThinkAgent（T2）接入后流式生成。"


def test_create_and_list_thread(client: TestClient) -> None:
    created = client.post("/api/v1/threads", json={"title": "登录改版"})
    assert created.status_code == 201
    body = created.json()
    assert body["mode"] == "solo"
    assert body["status"] == "open"
    assert body["title"] == "登录改版"
    listed = client.get("/api/v1/threads")
    assert listed.status_code == 200
    ids = [item["id"] for item in listed.json()["items"]]
    assert body["id"] in ids


def test_post_message_adds_user_and_placeholder(client: TestClient) -> None:
    thread_id = client.post("/api/v1/threads", json={}).json()["id"]
    before = client.get(f"/api/v1/threads/{thread_id}").json()["updated_at"]
    posted = client.post(
        f"/api/v1/threads/{thread_id}/messages",
        json={"content": "验证码改成 4 位"},
    )
    assert posted.status_code == 201
    detail = client.get(f"/api/v1/threads/{thread_id}").json()
    roles = [m["role"] for m in detail["messages"]]
    assert roles[-2:] == ["user", "assistant"]
    assert detail["messages"][-1]["content"] == PLACEHOLDER
    assert detail["updated_at"] >= before


def test_patch_picked(client: TestClient) -> None:
    thread_id = client.post("/api/v1/threads", json={}).json()["id"]
    patched = client.patch(
        f"/api/v1/threads/{thread_id}",
        json={"picked": ["点1", "点2"]},
    )
    assert patched.status_code == 200
    assert patched.json()["picked"] == ["点1", "点2"]
    cleared = client.patch(f"/api/v1/threads/{thread_id}", json={"picked": []})
    assert cleared.json()["picked"] == []


def test_thread_not_found(client: TestClient) -> None:
    response = client.get(
        "/api/v1/threads/00000000-0000-0000-0000-000000000000"
    )
    assert response.status_code == 404
    assert response.json()["detail"] == "THREAD_NOT_FOUND"


def test_empty_message_content(client: TestClient) -> None:
    thread_id = client.post("/api/v1/threads", json={}).json()["id"]
    response = client.post(
        f"/api/v1/threads/{thread_id}/messages",
        json={"content": "  "},
    )
    assert response.status_code == 400
    assert response.json()["detail"] == "EMPTY_CONTENT"
```

- [ ] **Step 2: Run — expect fail**

```bash
cd api && python -m pytest tests/test_threads.py -v
```

Expected: 404 on `/api/v1/threads` or routing miss.

- [ ] **Step 3: Implement router**

Create `api/app/api/v1/threads.py` (pattern like `needs.py`):

- `GET ""` → `ThreadListOut` order by `updated_at.desc()`
- `POST ""` → 201; title default `"新对话"` if missing/blank; `picked=[]`
- `GET /{id}` → detail with messages ordered by `created_at`
- `PATCH /{id}` → only `title` / `picked` from `ThreadPatch`; bump `updated_at`
- `POST /{id}/messages` → trim content; empty → 400 `EMPTY_CONTENT`; add user + placeholder assistant; touch thread `updated_at`; return 201 with `{ "messages": [user, assistant] }` **or** full `ThreadDetailOut` — **choose full `ThreadDetailOut`** for simpler UI refresh

Serialize enum `.value`. Register in `router.py`:

```python
from app.api.v1 import ai, biz_lines, decisions, library, needs, threads
# ...
api_router.include_router(threads.router)
```

- [ ] **Step 4: Run API tests**

```bash
cd api && python -m pytest tests/test_threads.py tests/test_thread_models.py -q
```

Expected: PASS

- [ ] **Step 5: Stop for human Pass**（Pass 后再 commit）

Suggested message: `feat(api): add /threads CRUD with placeholder assistant messages`

---

### Task T1.3: Web client + `/think` wiring

**Files:**
- Create: `web/src/lib/think/types.ts`
- Create: `web/src/lib/think/client.ts`
- Create: `web/src/lib/think/group.ts`
- Create: `web/src/lib/think/group.test.ts`
- Create: `web/src/lib/think/index.ts`
- Modify: `web/src/components/think/think-workspace.tsx`
- Modify: `web/src/components/think/thread-rail.tsx` / `chat-panel.tsx` / `picked-bar.tsx` / `aside-panel.tsx` as needed for props
- Modify: `docs/superpowers/plans/2026-11-05-pm-ai-workbench-p0-pipeline.md` (Wave T pointer)
- Modify: `docs/superpowers/specs/2026-11-13-think-t1-thread-api-design.md` status → Accepted + plan link

**Interfaces:**
- Consumes: `/api/v1/threads*`
- Produces: `listThreads`, `createThread`, `getThread`, `patchThread`, `postThreadMessage`, `groupThreadsByDay`

- [ ] **Step 1: Failing group test (A6)**

```ts
import { describe, expect, it } from "vitest"
import { groupThreadsByDay } from "./group"
import type { ThreadSummary } from "./types"

describe("groupThreadsByDay", () => {
  it("buckets by calendar day label", () => {
    const items: ThreadSummary[] = [
      {
        id: "a",
        title: "今天",
        mode: "solo",
        status: "open",
        need_id: null,
        picked: [],
        updated_at: new Date().toISOString(),
      },
    ]
    const groups = groupThreadsByDay(items)
    expect(groups.length).toBeGreaterThanOrEqual(1)
    expect(groups[0].threads.map((t) => t.id)).toContain("a")
  })
})
```

- [ ] **Step 2: Implement `types` + `client` + `group`**

Types mirror API. Client uses `apiFetch` like `web/src/lib/library/client.ts`.

`groupThreadsByDay`: sort by `updated_at` desc; group labels compatible with current rail (e.g. `今天` / `更早` — match existing `thread-rail` if it expects `group` string).

Map API roles `user`/`assistant` → chat UI roles used today (`me`/`ai`) **inside workspace adapter**, keep API types clean.

- [ ] **Step 3: Wire `ThinkWorkspace`**

- On mount / threadId change: `getThread` or list+detail
- Rail: `listThreads` + `groupThreadsByDay`; create → `createThread` → `router.push(/think/{id})`
- Send → `postThreadMessage` → set state from returned detail
- Toggle/clear picked → `patchThread({ picked })`
- 「生成需求」: `appToast.info("生成需求", "T3 接入后再开放")` — **do not** call `createNeedFromThread`
- Aside sources: empty list or keep read-only Mock display without writing Mock threads
- Loading / 404 states for missing thread

- [ ] **Step 4: Run web tests + tsc**

```bash
cd web && npm test -- src/lib/think --reporter=dot && npx tsc --noEmit
```

Expected: PASS

- [ ] **Step 5: Docs pointers**

In pipeline plan Wave P / after K.R, add:

```markdown
## Wave T — 聊需求 P0（solo）

> T1 spec: [`../specs/2026-11-13-think-t1-thread-api-design.md`](../specs/2026-11-13-think-t1-thread-api-design.md)  
> T1 plan: [`2026-11-13-think-t1-thread-api.md`](./2026-11-13-think-t1-thread-api.md)

- [ ] T1 Thread API + `/think` 接线
- [ ] T2 ThinkAgent SSE
- [ ] T3 attach-need + delta
- [ ] T4 retrieve 抽屉
```

Spec header → `Accepted` + plan link.

- [ ] **Step 6: Manual smoke M1–M4**（记在 Pass 备注）

- [ ] **Step 7: Stop for human Pass**（Pass 后再 commit）

Suggested message: `feat(web): wire /think to threads API`

---

## Acceptance checklist

| # | Check | Task |
|---|-------|------|
| 1 | POST/GET threads | T1.2 A1 |
| 2 | Message + placeholder assistant | T1.2 A2 |
| 3 | PATCH picked | T1.2 A3 |
| 4 | 404 / EMPTY_CONTENT | T1.2 A4–A5 |
| 5 | `/think` no Mock write for threads | T1.3 |
| 6 | 生成需求 blocked with T3 toast | T1.3 M4 |
| 7 | pytest + web + tsc | T1.2–T1.3 |

---

## Spec coverage self-review

| Spec section | Plan task |
|--------------|-----------|
| §2 models | T1.1 |
| §3 API | T1.2 |
| §4 frontend | T1.3 |
| §5 tests A1–A6 / M1–M4 | T1.2–T1.3 |
| §6 micro-tasks T1.1–T1.3 | this plan |
| Placeholder copy | T1.2 constant |
| picked PATCH | T1.2 + T1.3 |
| No Agent/SSE/attach | Global Constraints |

No TBD placeholders.
