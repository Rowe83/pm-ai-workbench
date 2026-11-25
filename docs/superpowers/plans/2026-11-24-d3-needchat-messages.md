# D.3 NeedChat Messages Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Persist NeedChat on real Needs (`need_messages`), dual-write chat/command stubs on POST, seed a system opener on attach-need, and wire `ApiNeedWorkspace` with a reusable chat shell + shortcut bar.

**Architecture:** Approach A — Need-scoped `need_messages` table, sync POST that inserts `user` + `assistant|proto|doc` in one transaction. Command resolution prefers `client_command`, else Chinese keyword substrings. Attach-need inserts one `system` opener in the same transaction as Need creation. Frontend maps API roles onto Mock-like bubbles; proto/doc are light stub cards (no fake canvas links).

**Tech Stack:** FastAPI · SQLAlchemy 2 · Alembic · Pydantic · pytest · Next.js · TypeScript · Tailwind · shadcn

**Spec:** [`../specs/2026-11-24-d3-needchat-messages-design.md`](../specs/2026-11-24-d3-needchat-messages-design.md)

## Global Constraints

- No ThinkAgent SSE in `/make`; no ProtoAgent/DocAgent; do not mutate Need stage flags (`proto_ready`, `doc_ready`, etc.) on stub commands
- No `delta` role this wave; roles are exactly `system|user|assistant|proto|doc`
- Keyword priority when both proto and doc substrings appear: **proto group first**, then doc (lock with unit test)
- `user.meta` and reply `meta` both carry `{ "command": "gen_proto"|"gen_doc" }` on command paths; idle chat → `meta=null`
- Human Pass gate (`.cursorrules` §5): stop after each task; no commit until Pass; use `/usr/local/bin/git` or `commit -F` if `git commit --trailer` wrapper fails
- Pass 输出必含：改动文件、自动化结果、逐步冒烟、需人工补充处、建议 commit
- Frontend: no `any`; files ≤500 lines; Tailwind only

## File map

| Path | Responsibility |
|------|----------------|
| `api/app/models/need_message.py` | `NeedMessage` + `NeedMessageRole` |
| `api/alembic/versions/20261124_0008_need_messages.py` | migration |
| `api/app/models/__init__.py` | export model |
| `api/app/schemas/need_message.py` | create / out / list / post response |
| `api/app/services/need_messages.py` | parse command, list, post dual-write, opener helper |
| `api/app/services/attach_need.py` | call opener after Need flush |
| `api/app/api/v1/need_messages.py` | GET/POST router (or mount on needs) |
| `api/app/api/v1/router.py` | include router |
| `api/tests/test_need_messages.py` | pytest coverage |
| `web/src/lib/needs/types.ts` | message types |
| `web/src/lib/needs/client.ts` | list/post clients |
| `web/src/lib/needs/index.ts` | re-exports |
| `web/src/components/need-workspace/api-need-chat-stream.tsx` | message list UI |
| `web/src/components/need-workspace/api-need-chat-composer.tsx` | shortcuts + input |
| `web/src/components/need-workspace/api-need-workspace.tsx` | load/send wiring |
| `docs/superpowers/plans/2026-11-05-pm-ai-workbench-p0-pipeline.md` | D.3 check + links |
| Spec header | Accepted + plan link |

### Locked constants (implement exactly)

| Name | Value |
|------|--------|
| Opener template | `已从聊需求挂入 · {name}。可聊补充，或点下方命令。` |
| Idle assistant | `已记下。可用命令：生成原型 / 出文档。` |
| Proto stub | `已收到生成原型请求，后续波次接入。` |
| Doc stub | `已收到出文档请求，后续波次接入。` |
| `client_command` values | `gen_proto` \| `gen_doc` |
| Proto keywords | `生成原型`, `改原型`, `出原型` |
| Doc keywords | `出文档`, `生成文档` |
| Migration revision | `20261124_0008`；`down_revision = "20261113_0007"` |

---

### Task D.3.1: BE need_messages + attach opener + pytest

**Files:**
- Create: `api/app/models/need_message.py`
- Create: `api/alembic/versions/20261124_0008_need_messages.py`
- Modify: `api/app/models/__init__.py`
- Create: `api/app/schemas/need_message.py`
- Create: `api/app/services/need_messages.py`
- Modify: `api/app/services/attach_need.py`
- Create: `api/app/api/v1/need_messages.py`
- Modify: `api/app/api/v1/router.py`
- Create: `api/tests/test_need_messages.py`

**Interfaces:**
- Produces:
  - `class NeedMessageRole(str, enum.Enum): system|user|assistant|proto|doc`
  - `class NeedMessage` table `need_messages`
  - `def parse_need_command(content: str, client_command: Optional[str]) -> Optional[str]` → `gen_proto` \| `gen_doc` \| `None`
  - `def add_attach_opener(db, need: Need) -> NeedMessage`  # no commit
  - `def list_need_messages(db, need_id: str) -> list[NeedMessage]`  # raises `NeedNotFound`
  - `def post_need_message(db, need_id: str, *, content: str, client_command: Optional[str]) -> tuple[NeedMessage, NeedMessage]`  # raises `NeedNotFound` \| `EmptyContent` \| `InvalidCommand`
  - Routes: `GET/POST /api/v1/needs/{need_id}/messages`

- [x] **Step 1: Write failing tests**

Create `api/tests/test_need_messages.py`:

```python
from __future__ import annotations

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.models.need import Need
from app.services.need_messages import parse_need_command


def _attach(client: TestClient, title: str = "登录改版") -> str:
    thread_id = client.post("/api/v1/threads", json={"title": title}).json()["id"]
    client.patch(
        f"/api/v1/threads/{thread_id}",
        json={"picked": ["点A"]},
    )
    body = client.post(
        f"/api/v1/threads/{thread_id}/attach-need",
        json={"title": title, "biz_code": "main_app"},
    ).json()
    return body["need_id"]


def test_parse_prefers_client_command() -> None:
    assert parse_need_command("出文档", "gen_proto") == "gen_proto"


def test_parse_proto_before_doc_when_both() -> None:
    assert parse_need_command("请生成原型并出文档", None) == "gen_proto"


def test_parse_doc_keyword() -> None:
    assert parse_need_command("帮我出文档", None) == "gen_doc"


def test_parse_idle() -> None:
    assert parse_need_command("验证码改四位", None) is None


def test_attach_seeds_system_opener(client: TestClient) -> None:
    need_id = _attach(client, "登录改版")
    res = client.get(f"/api/v1/needs/{need_id}/messages")
    assert res.status_code == 200
    msgs = res.json()["messages"]
    assert len(msgs) == 1
    assert msgs[0]["role"] == "system"
    assert msgs[0]["content"] == "已从聊需求挂入 · 登录改版。可聊补充，或点下方命令。"


def test_idle_chat_dual_write(client: TestClient, db_session: Session) -> None:
    need_id = _attach(client)
    before = db_session.get(Need, need_id)
    assert before is not None
    flags = (
        before.proto_ready,
        before.proto_final,
        before.doc_ready,
        before.pkg_ready,
    )
    res = client.post(
        f"/api/v1/needs/{need_id}/messages",
        json={"content": "验证码改四位"},
    )
    assert res.status_code == 200
    pair = res.json()["messages"]
    assert len(pair) == 2
    assert pair[0]["role"] == "user"
    assert pair[0]["content"] == "验证码改四位"
    assert pair[0]["meta"] is None
    assert pair[1]["role"] == "assistant"
    assert pair[1]["content"] == "已记下。可用命令：生成原型 / 出文档。"
    assert pair[1]["meta"] is None

    listed = client.get(f"/api/v1/needs/{need_id}/messages").json()["messages"]
    assert len(listed) == 3  # system + user + assistant

    db_session.refresh(before)
    assert (
        before.proto_ready,
        before.proto_final,
        before.doc_ready,
        before.pkg_ready,
    ) == flags


def test_client_command_proto(client: TestClient) -> None:
    need_id = _attach(client)
    res = client.post(
        f"/api/v1/needs/{need_id}/messages",
        json={"content": "生成原型", "client_command": "gen_proto"},
    )
    assert res.status_code == 200
    user, reply = res.json()["messages"]
    assert user["meta"] == {"command": "gen_proto"}
    assert reply["role"] == "proto"
    assert reply["content"] == "已收到生成原型请求，后续波次接入。"
    assert reply["meta"] == {"command": "gen_proto"}


def test_keyword_doc(client: TestClient) -> None:
    need_id = _attach(client)
    res = client.post(
        f"/api/v1/needs/{need_id}/messages",
        json={"content": "请出文档"},
    )
    assert res.status_code == 200
    _, reply = res.json()["messages"]
    assert reply["role"] == "doc"
    assert reply["meta"] == {"command": "gen_doc"}


def test_unknown_need_404(client: TestClient) -> None:
    assert (
        client.get("/api/v1/needs/n_missing/messages").status_code == 404
    )
    assert (
        client.post(
            "/api/v1/needs/n_missing/messages",
            json={"content": "hi"},
        ).status_code
        == 404
    )


def test_empty_content_422(client: TestClient) -> None:
    need_id = _attach(client)
    res = client.post(
        f"/api/v1/needs/{need_id}/messages",
        json={"content": "   "},
    )
    assert res.status_code == 422


def test_invalid_client_command_422(client: TestClient) -> None:
    need_id = _attach(client)
    res = client.post(
        f"/api/v1/needs/{need_id}/messages",
        json={"content": "x", "client_command": "nope"},
    )
    assert res.status_code == 422
```

- [x] **Step 2: Run tests to verify they fail**

Run: `cd api && python -m pytest tests/test_need_messages.py -v`  
Expected: FAIL (import / 404 / missing routes)

- [x] **Step 3: Model + migration**

Create `api/app/models/need_message.py`:

```python
from __future__ import annotations

import enum
import uuid
from datetime import datetime
from typing import Any, Optional

from sqlalchemy import DateTime, Enum, ForeignKey, Index, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column
from sqlalchemy.types import JSON, Uuid

from app.db import Base


def _str_enum(enum_cls: type[enum.Enum], name: str) -> Enum:
    return Enum(
        enum_cls,
        name=name,
        native_enum=False,
        values_callable=lambda cls: [item.value for item in cls],
    )


class NeedMessageRole(str, enum.Enum):
    system = "system"
    user = "user"
    assistant = "assistant"
    proto = "proto"
    doc = "doc"
    # delta reserved for a later wave — not accepted by D.3 API


class NeedMessage(Base):
    __tablename__ = "need_messages"
    __table_args__ = (
        Index("ix_need_messages_need_created", "need_id", "created_at"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    need_id: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("needs.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    role: Mapped[NeedMessageRole] = mapped_column(
        _str_enum(NeedMessageRole, "need_message_role"),
        nullable=False,
    )
    content: Mapped[str] = mapped_column(Text, nullable=False)
    meta: Mapped[Optional[dict[str, Any]]] = mapped_column(JSON, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
```

Create migration `api/alembic/versions/20261124_0008_need_messages.py` with `revision="20261124_0008"`, `down_revision="20261113_0007"`, creating `need_messages` with the columns above + index.

Export from `api/app/models/__init__.py`.

- [x] **Step 4: Schemas + service**

Create `api/app/schemas/need_message.py`:

```python
from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any, List, Literal, Optional

from pydantic import BaseModel, Field, field_validator


ClientCommand = Literal["gen_proto", "gen_doc"]


class NeedMessageCreate(BaseModel):
    content: str
    client_command: Optional[ClientCommand] = None

    @field_validator("content")
    @classmethod
    def content_not_blank(cls, value: str) -> str:
        if not value or not value.strip():
            raise ValueError("content must not be blank")
        return value


class NeedMessageOut(BaseModel):
    id: uuid.UUID
    need_id: str
    role: str
    content: str
    meta: Optional[dict[str, Any]] = None
    created_at: datetime

    model_config = {"from_attributes": True}


class NeedMessageListOut(BaseModel):
    messages: List[NeedMessageOut]


class NeedMessagePostOut(BaseModel):
    messages: List[NeedMessageOut] = Field(min_length=2, max_length=2)
```

Create `api/app/services/need_messages.py` with locked copy strings and:

```python
PROTO_KEYWORDS = ("生成原型", "改原型", "出原型")
DOC_KEYWORDS = ("出文档", "生成文档")

IDLE_ASSISTANT = "已记下。可用命令：生成原型 / 出文档。"
PROTO_STUB = "已收到生成原型请求，后续波次接入。"
DOC_STUB = "已收到出文档请求，后续波次接入。"


def opener_content(need_name: str) -> str:
    return f"已从聊需求挂入 · {need_name}。可聊补充，或点下方命令。"


def parse_need_command(
    content: str, client_command: Optional[str]
) -> Optional[str]:
    if client_command in ("gen_proto", "gen_doc"):
        return client_command
    text = (content or "").strip().casefold()
    for kw in PROTO_KEYWORDS:
        if kw.casefold() in text:
            return "gen_proto"
    for kw in DOC_KEYWORDS:
        if kw.casefold() in text:
            return "gen_doc"
    return None


class NeedNotFound(Exception):
    pass


class EmptyContent(Exception):
    pass


def add_attach_opener(db: Session, need: Need) -> NeedMessage:
    row = NeedMessage(
        need_id=need.id,
        role=NeedMessageRole.system,
        content=opener_content(need.name),
        meta=None,
    )
    db.add(row)
    db.flush()
    return row


def list_need_messages(db: Session, need_id: str) -> list[NeedMessage]:
    if db.get(Need, need_id) is None:
        raise NeedNotFound
    stmt = (
        select(NeedMessage)
        .where(NeedMessage.need_id == need_id)
        .order_by(NeedMessage.created_at.asc(), NeedMessage.id.asc())
    )
    return list(db.scalars(stmt).all())


def post_need_message(
    db: Session,
    need_id: str,
    *,
    content: str,
    client_command: Optional[str],
) -> tuple[NeedMessage, NeedMessage]:
    if db.get(Need, need_id) is None:
        raise NeedNotFound
    text = (content or "").strip()
    if not text:
        raise EmptyContent
    command = parse_need_command(text, client_command)
    user_meta = {"command": command} if command else None
    user = NeedMessage(
        need_id=need_id,
        role=NeedMessageRole.user,
        content=text,
        meta=user_meta,
    )
    if command == "gen_proto":
        reply = NeedMessage(
            need_id=need_id,
            role=NeedMessageRole.proto,
            content=PROTO_STUB,
            meta={"command": "gen_proto"},
        )
    elif command == "gen_doc":
        reply = NeedMessage(
            need_id=need_id,
            role=NeedMessageRole.doc,
            content=DOC_STUB,
            meta={"command": "gen_doc"},
        )
    else:
        reply = NeedMessage(
            need_id=need_id,
            role=NeedMessageRole.assistant,
            content=IDLE_ASSISTANT,
            meta=None,
        )
    db.add(user)
    db.add(reply)
    db.commit()
    db.refresh(user)
    db.refresh(reply)
    return user, reply
```

- [x] **Step 5: Wire attach + HTTP routes**

In `attach_need_from_thread`, after Need/Decision/thread system message flush, call `add_attach_opener(db, need)` (still no commit — caller commits).

Create `api/app/api/v1/need_messages.py`:

```python
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.db import get_db
from app.schemas.need_message import (
    NeedMessageCreate,
    NeedMessageListOut,
    NeedMessageOut,
    NeedMessagePostOut,
)
from app.services.need_messages import (
    EmptyContent,
    NeedNotFound,
    list_need_messages,
    post_need_message,
)

router = APIRouter(prefix="/needs", tags=["need-messages"])


def _out(row) -> NeedMessageOut:
    return NeedMessageOut.model_validate(row)


@router.get("/{need_id}/messages", response_model=NeedMessageListOut)
def get_messages(need_id: str, db: Session = Depends(get_db)) -> dict:
    try:
        rows = list_need_messages(db, need_id)
    except NeedNotFound as exc:
        raise HTTPException(status_code=404, detail="NEED_NOT_FOUND") from exc
    return {"messages": [_out(r) for r in rows]}


@router.post("/{need_id}/messages", response_model=NeedMessagePostOut)
def create_message(
    need_id: str,
    payload: NeedMessageCreate,
    db: Session = Depends(get_db),
) -> dict:
    try:
        user, reply = post_need_message(
            db,
            need_id,
            content=payload.content,
            client_command=payload.client_command,
        )
    except NeedNotFound as exc:
        raise HTTPException(status_code=404, detail="NEED_NOT_FOUND") from exc
    except EmptyContent as exc:
        raise HTTPException(status_code=422, detail="EMPTY_CONTENT") from exc
    return {"messages": [_out(user), _out(reply)]}
```

Register in `api/app/api/v1/router.py`: `from app.api.v1 import need_messages` + `include_router(need_messages.router)`.

Note: Pydantic `NeedMessageCreate` already rejects blank `content` and invalid `client_command` with 422 — keep service `EmptyContent` as defense in depth for stripped whitespace if the schema validator only checks pre-strip; prefer schema `strip` then non-empty so HTTP 422 comes from validation consistently. Align tests with whichever path you choose (both must yield 422).

- [x] **Step 6: Run tests to verify they pass**

Run: `cd api && python -m pytest tests/test_need_messages.py -v`  
Also re-run attach suite: `python -m pytest tests/test_attach_need.py -v`  
Expected: all PASS

- [x] **Step 7: Stop for Pass gate**

Output: 改动文件列表、pytest 结果、冒烟（attach → GET messages 见开场；POST 闲聊/命令）、建议 commit message。**Do not commit until Pass.**

Suggested commit after Pass:

```bash
git add api/app/models/need_message.py api/alembic/versions/20261124_0008_need_messages.py \
  api/app/models/__init__.py api/app/schemas/need_message.py \
  api/app/services/need_messages.py api/app/services/attach_need.py \
  api/app/api/v1/need_messages.py api/app/api/v1/router.py \
  api/tests/test_need_messages.py
git commit -m "feat(api): add need_messages dual-write and attach opener"
```

---

### Task D.3.2: FE client + ApiNeedWorkspace chat shell

**Files:**
- Modify: `web/src/lib/needs/types.ts`
- Modify: `web/src/lib/needs/client.ts`
- Modify: `web/src/lib/needs/index.ts`
- Create: `web/src/components/need-workspace/api-need-chat-stream.tsx`
- Create: `web/src/components/need-workspace/api-need-chat-composer.tsx`
- Modify: `web/src/components/need-workspace/api-need-workspace.tsx`

**Interfaces:**
- Consumes: `GET/POST /api/v1/needs/{id}/messages` from D.3.1
- Produces:
  - `type NeedMessageRole = "system"|"user"|"assistant"|"proto"|"doc"`
  - `type NeedMessageApi = { id, need_id, role, content, meta, created_at }`
  - `listNeedMessages(needId) => Promise<{ messages: NeedMessageApi[] }>`
  - `postNeedMessage(needId, { content, client_command? }) => Promise<{ messages: NeedMessageApi[] }>`

- [x] **Step 1: Types + client**

Add to `types.ts`:

```typescript
export type NeedMessageRole =
  | "system"
  | "user"
  | "assistant"
  | "proto"
  | "doc"

export type NeedClientCommand = "gen_proto" | "gen_doc"

export type NeedMessageApi = {
  id: string
  need_id: string
  role: NeedMessageRole
  content: string
  meta: { command?: NeedClientCommand } | null
  created_at: string
}

export type NeedMessageListResponse = {
  messages: NeedMessageApi[]
}

export type NeedMessagePostBody = {
  content: string
  client_command?: NeedClientCommand | null
}
```

Add to `client.ts`:

```typescript
export const listNeedMessages = (needId: string) =>
  apiFetch<NeedMessageListResponse>(
    `/api/v1/needs/${encodeURIComponent(needId)}/messages`
  )

export const postNeedMessage = (
  needId: string,
  body: NeedMessagePostBody
) =>
  apiFetch<NeedMessageListResponse>(
    `/api/v1/needs/${encodeURIComponent(needId)}/messages`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }
  )
```

Re-export from `index.ts`.

- [x] **Step 2: Chat stream component**

Create `api-need-chat-stream.tsx` — map roles:

- `system` → centered muted text
- `user` →「你」bubble (reuse Mock spacing/typography classes)
- `assistant` →「助手」bubble
- `proto` → card title「原型 · 待接入」+ `content`
- `doc` → card title「文档 · 待接入」+ `content`

Props: `{ messages: NeedMessageApi[] }`. Use `message.id` as key. No `mockDb`. No links to `/design`. Keep file under 500 lines.

- [x] **Step 3: Composer**

Create `api-need-chat-composer.tsx`:

- Shortcuts: `生成原型` → `{ content: "生成原型", client_command: "gen_proto" }`; `出文档` → `{ content: "出文档", client_command: "gen_doc" }`
- Textarea + 发送; Enter (no Shift) sends
- Props: `{ disabled?: boolean; onSend: (body: NeedMessagePostBody) => Promise<void> }`
- Clear draft only after successful `onSend`

- [x] **Step 4: Wire ApiNeedWorkspace**

In `api-need-workspace.tsx`:

1. After need loads successfully, `listNeedMessages(needId)` into state.
2. Layout: keep header + decision aside; add chat column with stream + composer (grid may become conclusion | chat | status, or conclusion on top / chat below — prefer **left chat flex-1, right status 280px**, decision summary above chat or as a compact strip so chat is primary).
3. `handleSend`: call `postNeedMessage`, append returned pair to local messages; on error set inline error string.
4. Keep existing decision load behavior.

Ensure no `any`; stay ≤500 lines per file (extract if needed).

- [x] **Step 5: Typecheck**

Run: `cd web && npx tsc --noEmit` (or project’s usual check)  
Expected: clean for touched files

- [x] **Step 6: Stop for Pass gate**

冒烟：挂 Need → 打开 `/make/:id` 见开场 → 发闲聊见助手回执 → 点「生成原型」「出文档」见占位卡 → 刷新消息仍在。  
**Do not commit until Pass.**

Suggested commit:

```bash
git add web/src/lib/needs web/src/components/need-workspace/api-need-chat-stream.tsx \
  web/src/components/need-workspace/api-need-chat-composer.tsx \
  web/src/components/need-workspace/api-need-workspace.tsx
git commit -m "feat(web): wire ApiNeedWorkspace NeedChat messages"
```

---

### Task D.3.3: Docs + pipeline checkbox + smoke closeout

**Files:**
- Modify: `docs/superpowers/specs/2026-11-24-d3-needchat-messages-design.md` (status Accepted + plan link if not already)
- Modify: `docs/superpowers/plans/2026-11-05-pm-ai-workbench-p0-pipeline.md` — Task D.3 steps checked + links to spec/plan
- Modify: this plan — mark D.3.1–D.3.3 complete after Pass

- [x] **Step 1: Update controller pipeline**

Under `### Task D.3: NeedChat 消息` replace empty body with:

```markdown
> Spec: [`../specs/2026-11-24-d3-needchat-messages-design.md`](../specs/2026-11-24-d3-needchat-messages-design.md)  
> Plan: [`2026-11-24-d3-needchat-messages.md`](./2026-11-24-d3-needchat-messages.md)

- [x] **Step 1:** `need_messages` + GET/POST dual-write + attach system opener + pytest.
- [x] **Step 2:** `ApiNeedWorkspace` chat shell + shortcuts.
- [x] **Step 3:** 停 · 等人审。
```

Only check boxes after D.3.1/D.3.2 Passed.

- [x] **Step 2: Spec header**

Ensure:

```markdown
- **状态**：Accepted（2026-11-24）
- **实现计划**：[`../plans/2026-11-24-d3-needchat-messages.md`](../plans/2026-11-24-d3-needchat-messages.md)
```

- [x] **Step 3: Final smoke checklist**

1. Fresh attach-need → GET messages length 1 system  
2. Idle POST → assistant copy exact  
3. Keyword + shortcut → proto/doc  
4. Stage flags unchanged  
5. UI refresh persistence  

- [x] **Step 4: Stop for Pass gate**

Docs-only commit after Pass:

```bash
git add docs/superpowers/specs/2026-11-24-d3-needchat-messages-design.md \
  docs/superpowers/plans/2026-11-05-pm-ai-workbench-p0-pipeline.md \
  docs/superpowers/plans/2026-11-24-d3-needchat-messages.md
git commit -m "docs: mark D.3 NeedChat complete in pipeline"
```

---

## Spec coverage self-check

| Spec requirement | Task |
|------------------|------|
| `need_messages` model + roles | D.3.1 |
| GET/POST messages | D.3.1 |
| Dual-write idle / proto / doc | D.3.1 |
| Keyword + client_command | D.3.1 |
| Attach system opener | D.3.1 |
| No stage mutation | D.3.1 tests |
| FE reuse shell + shortcuts | D.3.2 |
| Light proto/doc cards | D.3.2 |
| Pipeline / acceptance | D.3.3 |

## Placeholder / consistency scan

- Locked copy strings match spec §3.2 / §4.4  
- Migration revises `20261113_0007`  
- `parse_need_command` proto-before-doc matches spec §4.3  
- No SSE / delta / Agent work in any task  
