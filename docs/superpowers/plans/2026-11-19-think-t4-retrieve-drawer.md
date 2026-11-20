# Think T4 Retrieve Drawer + Inject Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let `/think` PMs explicitly retrieve library hits in the aside drawer, select chunks, and inject those chunks into the next ThinkAgent turn via `chunk_ids` on `POST /threads/{id}/messages`.

**Architecture:** Drawer calls existing `POST /library/retrieve`. Send path extends `ThreadMessageCreate` with optional `chunk_ids` + `retrieve_query`. Before persisting the user message, the API loads those `LibraryChunk` rows, asserts each item is in the thread’s effective corpus (need∪public or default-biz∪public), formats a context block, and passes it into `ThinkAgent`. On success it writes a `RetrievalLog` with `source=chunk_ids`. Empty/omitted `chunk_ids` keeps T2/T3.b behavior.

**Tech Stack:** FastAPI · SQLAlchemy 2 · pytest · Next.js · TypeScript · vitest · Tailwind · shadcn patterns

**Spec:** [`../specs/2026-11-19-think-t4-retrieve-drawer-design.md`](../specs/2026-11-19-think-t4-retrieve-drawer-design.md)

## Global Constraints

- Approach A only: no server auto-retrieve on send; no Citation table; no session citation basket; do not change「分支」placeholder
- SSE event set unchanged (`meta` / `token` / `done` / `proposal` / `error`); only request body grows
- Corpus: `thread.need_id` → need biz; else first `BizLine` by `sort_order.asc(), code.asc()` (same as `GET /biz-lines`)
- Reject any bad `chunk_id` with `CHUNK_OUT_OF_CORPUS` **before** opening SSE and **before** persisting the user message
- Prompts live under `services/ai_engine/prompts/`; no long prompt strings hard-coded in Python
- **Human Pass gate** (`.cursorrules` §5): stop after each task; no commit until Pass; use `/usr/local/bin/git` or `commit -F` if `git commit --trailer` wrapper fails
- **Pass 输出必含人工冒烟**：改动文件、自动化结果、逐步冒烟、需人工补充处、建议 commit
- Frontend: no `any`; files ≤500 lines; Tailwind only

## File map

| Path | Responsibility |
|------|----------------|
| `api/app/schemas/thread.py` | `chunk_ids`, `retrieve_query` on create |
| `api/app/services/chunk_inject.py` | resolve corpus, load chunks, format block, write RetrievalLog |
| `api/app/agents/think_agent.py` | optional `context_block` in `build_messages` / `turn_stream` |
| `api/app/api/v1/threads.py` | validate chunks pre-commit; pass context into stream |
| `services/ai_engine/prompts/think_solo_turn.yaml` | short note: use 参考资料 when present |
| `api/tests/test_chunk_inject.py` | A1–A4 API + unit format |
| `web/src/lib/think/types.ts` | post message options types |
| `web/src/lib/think/client.ts` | send `chunk_ids` / `retrieve_query` |
| `web/src/lib/think/chunk-selection.ts` | pure helpers: default-select, toggle, body builder |
| `web/src/lib/think/chunk-selection.test.ts` | vitest for helpers |
| `web/src/components/think/aside-panel.tsx` | retrieve UI layout A |
| `web/src/components/think/use-aside-retrieve.ts` | search/submit/selection state |
| `web/src/components/think/think-workspace.tsx` | biz line bootstrap + pass ids on send |
| `docs/superpowers/plans/2026-11-05-pm-ai-workbench-p0-pipeline.md` | T4 check + links |
| Spec header | Accepted + plan link |

### Locked constants (implement exactly)

| Name | Value |
|------|--------|
| Per-chunk content cap | 2000 Unicode chars |
| Total context body cap | 8000 Unicode chars (after titles; truncate trailing chunks) |
| RetrievalLog.mode | `RetrievalMode.keyword` |
| RetrievalLog.effective_corpus_desc | `source=chunk_ids;biz={biz_line_id}` |
| Default retrieve_query | `"selected_chunks"` when body omits / blanks it |
| Context message role | second `system` message immediately after the main system prompt |
| Context header | starts with `## 参考资料` |

---

### Task T4.1: BE chunk inject + pytest

**Files:**
- Modify: `api/app/schemas/thread.py`
- Create: `api/app/services/chunk_inject.py`
- Modify: `api/app/agents/think_agent.py`
- Modify: `api/app/api/v1/threads.py`
- Modify: `services/ai_engine/prompts/think_solo_turn.yaml`
- Create: `api/tests/test_chunk_inject.py`

**Interfaces:**
- Produces:
  - `ThreadMessageCreate.chunk_ids: Optional[List[uuid.UUID]] = None`
  - `ThreadMessageCreate.retrieve_query: Optional[str] = None`
  - `class ChunkOutOfCorpus(Exception): code = "CHUNK_OUT_OF_CORPUS"`
  - `def first_biz_line_id(db: Session) -> Optional[uuid.UUID]`
  - `def resolve_inject_biz_line_id(db, *, need_id: Optional[str]) -> uuid.UUID`  # raises `NoBizLine`
  - `def load_context_block(db, *, chunk_ids: Sequence[uuid.UUID], biz_line_id: uuid.UUID) -> str`  # raises `ChunkOutOfCorpus`
  - `def write_chunk_inject_log(db, *, query, need_id, thread_id, biz_line_id, chunk_ids) -> None`
  - `ThinkAgent.build_messages(history, user_text, context_block: Optional[str] = None)`
  - `ThinkAgent.turn_stream(..., context_block: Optional[str] = None)`

- [ ] **Step 1: Write failing tests**

Create `api/tests/test_chunk_inject.py`:

```python
from __future__ import annotations

import json
import uuid
from typing import Any, Dict, List, Tuple
from unittest.mock import MagicMock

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
```

Adjust the foreign-chunk fixture if `Need` constructor fields differ — match `app/models/need.py` / seed patterns exactly when implementing.

- [ ] **Step 2: Run tests — expect FAIL**

```bash
cd api && python -m pytest tests/test_chunk_inject.py -q
```

Expected: import / attribute errors (`chunk_inject` missing, schema lacks fields).

- [ ] **Step 3: Implement schema + `chunk_inject` + ThinkAgent + threads wiring + prompt**

`api/app/schemas/thread.py` — extend create:

```python
class ThreadMessageCreate(BaseModel):
    content: str
    chunk_ids: Optional[List[uuid.UUID]] = None
    retrieve_query: Optional[str] = None
```

`api/app/services/chunk_inject.py` — implement helpers per **Interfaces** and constants table. `load_context_block` must:

1. Load all chunks by id (preserve request order).
2. If any id missing → `ChunkOutOfCorpus`.
3. Load parent `LibraryItem` for each; `assert_hits_in_corpus(items, biz_line_id, include_public=True)` (map `CrossKbDenied` → `ChunkOutOfCorpus`).
4. Return `format_context_block(...)`.

`format_context_block`: one section per chunk:

```text
## 参考资料

### {title}
路径: {heading_path joined by " > " or "—"}
{content[:2000]}
```

Stop appending when total length would exceed 8000 (keep header).

`write_chunk_inject_log`: add `RetrievalLog` row; caller commits with the request session **or** the stream session — prefer writing the log in `post_thread_message` on the request session **after** successful context load and **in the same commit as the user message** (so a later stream failure still recorded the intended inject; acceptable per spec). Alternative equally OK: write log at start of `_think_event_stream` before tokens. Pick **same commit as user message** for simpler tests.

`ThinkAgent.build_messages`:

```python
@staticmethod
def build_messages(
    history: List[Mapping[str, str]],
    user_text: str,
    context_block: Optional[str] = None,
) -> List[Dict[str, str]]:
    messages: List[Dict[str, str]] = [
        {"role": "system", "content": load_think_system_prompt()}
    ]
    if context_block:
        messages.append({"role": "system", "content": context_block})
    ...
```

Mirror `context_block` through `turn_stream`.

`post_thread_message` order:

1. Strip content; `EMPTY_CONTENT` if empty.
2. If `payload.chunk_ids`:
   - `biz = resolve_inject_biz_line_id(db, need_id=thread.need_id)` → HTTP 400 `NO_BIZ_LINE`
   - `block = load_context_block(...)` → HTTP 400 `CHUNK_OUT_OF_CORPUS`
   - `write_chunk_inject_log(...)`
3. Else `block = None`
4. Persist user message (+ log) and `commit`
5. `_think_event_stream(..., context_block=block)`

Prompt yaml — append one bullet under system:

```yaml
  若消息中出现「参考资料」段落，优先依据其中内容回答，并注明依据来源标题；资料不足时再提问。
```

- [ ] **Step 4: Run tests — expect PASS**

```bash
cd api && python -m pytest tests/test_chunk_inject.py tests/test_delta_propose.py tests/test_delta_resolve.py -q
```

Expected: all green.

- [ ] **Step 5: Stop for Human Pass** (do not commit)

Pass 包须含：

**冒烟（API）**

| # | 操作 | 期望 |
|---|------|------|
| B1 | `POST .../messages` with seeded `chunk_ids` | 200 SSE `done`；DB `retrieval_logs` 有 `source=chunk_ids` |
| B2 | same with `chunk_ids: []` | 200；无新 inject log（或 context 未注入） |
| B3 | random UUID in `chunk_ids` | 400 `CHUNK_OUT_OF_CORPUS`；messages 数不变 |

Suggested commit after Pass:

```bash
git add api/app/schemas/thread.py api/app/services/chunk_inject.py \
  api/app/agents/think_agent.py api/app/api/v1/threads.py \
  services/ai_engine/prompts/think_solo_turn.yaml api/tests/test_chunk_inject.py
# commit -F message:
# feat(api): inject selected library chunks into think turns
```

---

### Task T4.2: Web drawer retrieve + selection helpers

**Files:**
- Create: `web/src/lib/think/chunk-selection.ts`
- Create: `web/src/lib/think/chunk-selection.test.ts`
- Modify: `web/src/lib/think/types.ts`
- Modify: `web/src/lib/think/client.ts`
- Modify: `web/src/lib/think/index.ts` (re-exports)
- Create: `web/src/components/think/use-aside-retrieve.ts`
- Modify: `web/src/components/think/aside-panel.tsx`

**Interfaces:**
- Consumes: `retrieveLibrary`, `RetrieveHit` from `@/lib/library`
- Produces:
  - `buildMessagePayload(content, selectedIds, retrieveQuery) => { content, chunk_ids?: string[], retrieve_query?: string }`
  - `defaultSelectedIds(hits: { chunk_id?: string | null }[]) => string[]` (all non-null `chunk_id`)
  - `postThreadMessage(id, content, handlers, options?: { chunkIds?: string[]; retrieveQuery?: string })`
  - `AsidePanel` props: `needId`, `bizLineId`, `bizLineName`, `selectedChunkIds`, `onSelectedChunkIdsChange`, `retrieveQuery`, `onRetrieveQueryCommit`

- [ ] **Step 1: Write failing vitest**

`web/src/lib/think/chunk-selection.test.ts`:

```typescript
import { describe, expect, it } from "vitest"
import {
  buildMessagePayload,
  defaultSelectedIds,
  toggleChunkId,
} from "./chunk-selection"

describe("chunk-selection", () => {
  it("defaults to all chunk ids", () => {
    expect(
      defaultSelectedIds([
        { chunk_id: "a" },
        { chunk_id: null },
        { chunk_id: "b" },
      ])
    ).toEqual(["a", "b"])
  })

  it("omits chunk_ids when none selected", () => {
    expect(buildMessagePayload("hi", [], "q")).toEqual({ content: "hi" })
  })

  it("includes chunk_ids and retrieve_query when selected", () => {
    expect(buildMessagePayload("hi", ["a"], "验证码")).toEqual({
      content: "hi",
      chunk_ids: ["a"],
      retrieve_query: "验证码",
    })
  })

  it("toggles membership", () => {
    expect(toggleChunkId(["a", "b"], "a")).toEqual(["b"])
    expect(toggleChunkId(["b"], "a")).toEqual(["b", "a"])
  })
})
```

- [ ] **Step 2: Run — expect FAIL**

```bash
cd web && npx vitest run src/lib/think/chunk-selection.test.ts
```

- [ ] **Step 3: Implement helpers + client + aside UI**

`chunk-selection.ts` — implement the three functions (no `any`).

`client.ts` — change body:

```typescript
body: JSON.stringify({
  content,
  ...(options?.chunkIds && options.chunkIds.length > 0
    ? {
        chunk_ids: options.chunkIds,
        ...(options.retrieveQuery
          ? { retrieve_query: options.retrieveQuery }
          : {}),
      }
    : {}),
}),
```

`use-aside-retrieve.ts` — state: `draftQuery`, `committedQuery`, `hits`, `loading`, `error`; `handleRetrieve` calls `retrieveLibrary` with `need_id` or `biz_line_id`, `include_public: true`, `top_k: 8`, `modes: ["hybrid"]`. On success set hits + `onSelectedChunkIdsChange(defaultSelectedIds(hits))` + `onRetrieveQueryCommit(committed)`. Do **not** retrieve on draft keystrokes.

`aside-panel.tsx` — layout A:

- Keep 结论 + 分支 blocks.
- 引用来源: corpus badge; if no `needId` and no `bizLineId` →「无可用业务线，无法检索。」
- Else search input + 检索 button; Enter submits retrieve.
- Empty copy:「输入关键词检索知识库；勾选后随下一条消息注入。」
- List checkboxes; show「已选 n / m · 发送时注入」; level chip from `hit.level`.

- [ ] **Step 4: Run vitest — expect PASS**

```bash
cd web && npx vitest run src/lib/think/chunk-selection.test.ts
```

- [ ] **Step 5: Stop for Human Pass** (do not commit)

**冒烟（UI 未接线发送前）**

| # | 操作 | 期望 |
|---|------|------|
| U1 | 打开 `/think` 已有会话（若 workspace 尚未接线，可临时 story/或先做 T4.3 再冒烟本表） | 抽屉有搜索框 |
| U2 | 输入关键词不点检索 | 网络无 `/library/retrieve` |
| U3 | 点检索 | 出现勾选行且默认全选 |

若 T4.2 结束时 workspace 尚未接线，U1–U3 可在 T4.3 Pass 一并执行；本任务 Pass 至少要求 vitest 绿 + 代码审查抽屉组件。

Suggested commit:

```text
feat(web): add think aside retrieve selection UI
```

---

### Task T4.3: Workspace wiring + pipeline docs + smoke

**Files:**
- Modify: `web/src/components/think/think-workspace.tsx`
- Modify: `docs/superpowers/plans/2026-11-05-pm-ai-workbench-p0-pipeline.md`
- Modify: `docs/superpowers/specs/2026-11-19-think-t4-retrieve-drawer-design.md` (status Accepted, plan link — if not already)

**Interfaces:**
- Consumes: T4.1 API + T4.2 `AsidePanel` / `buildMessagePayload` / `postThreadMessage` options
- Produces: end-to-end inject from UI

- [ ] **Step 1: Wire workspace**

On mount / when detail loads:

```typescript
const lines = await fetchBizLines()
const first = lines[0] ?? null
// setDefaultBizLine(first)
```

State:

```typescript
const [selectedChunkIds, setSelectedChunkIds] = useState<string[]>([])
const [retrieveQuery, setRetrieveQuery] = useState<string>("")
```

`AsidePanel` props from detail + default biz.

`handleSend`:

```typescript
const payload = buildMessagePayload(text, selectedChunkIds, retrieveQuery)
await postThreadMessage(requestThreadId, payload.content, handlers, {
  chunkIds: payload.chunk_ids,
  retrieveQuery: payload.retrieve_query,
})
// keep selectedChunkIds after success (spec)
```

On `CHUNK_OUT_OF_CORPUS` / `NO_BIZ_LINE` / other `ApiError`: `appToast` with detail; return `false` without clearing composer if current code already preserves text — match existing error UX.

Keep `think-workspace.tsx` ≤500 lines; if over, extract a tiny `use-think-send.ts` rather than stuffing.

- [ ] **Step 2: Update pipeline checklist**

In `2026-11-05-pm-ai-workbench-p0-pipeline.md` Wave T:

- Mark T4 checked when implementation complete (after final Pass), and add links:

```markdown
> T4 spec: [`../specs/2026-11-19-think-t4-retrieve-drawer-design.md`](...)
> T4 plan: [`2026-11-19-think-t4-retrieve-drawer.md`](./2026-11-19-think-t4-retrieve-drawer.md)
- [ ] T4 retrieve 抽屉
```

(Leave checkbox empty until this task’s Pass; then check it in the same commit.)

- [ ] **Step 3: Manual smoke (required in Pass output)**

| # | 步骤 | 期望 |
|---|------|------|
| M1 | 种子语料；抽屉搜已知词 → 检索 | 命中默认勾选；角标正确 |
| M2 | 取消一条 → 发送 | Request JSON 含其余 `chunk_ids`；回复能贴资料 |
| M3 | 清空勾选 → 发送 | 无 `chunk_ids`；仍可聊 |
| M4 | 未挂需求 | `默认 · {name}`；检索可用 |
| M5 | DevTools 改坏一个 chunk id 重放 | 4xx toast；无半截 SSE |

- [ ] **Step 4: Stop for Human Pass** then commit

```text
feat(web): wire think retrieve inject into send path
```

Also flip pipeline T4 to `[x]` in that commit.

---

## Spec coverage self-check

| Spec § | Task |
|--------|------|
| 1.1 goals drawer + inject + empty skip | T4.1–T4.3 |
| 1.2 non-goals | Global Constraints |
| 3.2 chunk_ids / errors / pre-SSE reject | T4.1 |
| 3.3 context formatting + prompt file | T4.1 |
| 4 default biz line order | T4.1 `first_biz_line_id` + T4.3 `fetchBizLines()[0]` |
| 5 layout A | T4.2 |
| 6 errors / RetrievalLog mode | T4.1 constants |
| 7 tests + smoke | each task Pass |
| 8 microtasks | T4.1 / T4.2 / T4.3 |

## Placeholder scan

No TBD / “handle errors appropriately” left; constants and error codes are fixed above.
