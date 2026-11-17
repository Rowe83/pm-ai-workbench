# Think T2 ThinkAgent + SSE Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace T1 placeholder assistant replies with real solo ThinkAgent streaming via `AiGatewayAdapter.chat_stream`, expose `POST /threads/{id}/messages` as SSE, and wire `/think` to consume the stream.

**Architecture:** Extend Gateway with sync `chat_stream` (stub chunking + live OpenAI-compatible stream). Thin `ThinkAgent` loads external prompt, builds messages, yields deltas. Threads router commits user (+ rule title) first, streams SSE events, commits assistant only on success. Frontend replaces JSON `postThreadMessage` with SSE parser + incremental UI.

**Tech Stack:** FastAPI StreamingResponse · httpx · SQLAlchemy 2 · pytest · Next.js · TypeScript · vitest

**Spec:** [`../specs/2026-11-17-think-t2-agent-sse-design.md`](../specs/2026-11-17-think-t2-agent-sse-design.md)

## Global Constraints

- Solo only; no DecisionDelta / attach-need / retrieve
- All LLM egress via `AiGatewayAdapter` only
- Prompt text in `services/ai_engine/prompts/` — not hardcoded in agent/router
- Persist: user first; assistant only after successful stream
- Title: rule truncate to 30 chars when title is still `新对话`; no LLM `name_thread`
- Abolish placeholder copy `（占位）AI 回复将在 ThinkAgent（T2）接入后流式生成。`
- Front-end: no `any`
- **Human Pass gate** (`.cursorrules` §5): after each task’s implementation + tests, **stop**; file list / notes / test method; **do not commit and do not start next task until human Pass**; commit only after Pass
- Old git may reject Cursor `--trailer` — after Pass use `git write-tree` + `git commit-tree` + `git update-ref` if needed

## File map

| Path | Responsibility |
|------|----------------|
| `api/app/agents/gateway.py` | add `chat_stream` (+ stub/live helpers) |
| `api/tests/test_gateway_stream.py` | G1 stub stream tests |
| `services/ai_engine/prompts/think_solo_turn.yaml` | system prompt for solo turn |
| `api/app/agents/think_agent.py` | ThinkAgent turn_stream |
| `api/app/agents/__init__.py` | export ThinkAgent if useful |
| `api/app/api/v1/threads.py` | SSE `POST .../messages`; drop placeholder |
| `api/tests/test_threads.py` | rewrite A2 → A2'/A2e/title; keep A1/A3–A5 |
| `web/src/lib/think/types.ts` | SSE event types |
| `web/src/lib/think/sse.ts` | parse SSE frames (pure) |
| `web/src/lib/think/sse.test.ts` | A6' |
| `web/src/lib/think/client.ts` | streaming `postThreadMessage` |
| `web/src/lib/think/index.ts` | barrel exports |
| `web/src/components/think/think-workspace.tsx` | consume stream callbacks |
| `docs/superpowers/plans/2026-11-05-pm-ai-workbench-p0-pipeline.md` | Wave T T2 pointers |
| Spec header | Accepted + plan link (docs step) |

---

### Task T2.1: Gateway `chat_stream` + prompt skeleton

**Files:**
- Modify: `api/app/agents/gateway.py`
- Create: `api/tests/test_gateway_stream.py`
- Create: `services/ai_engine/prompts/think_solo_turn.yaml`

**Interfaces:**
```python
def chat_stream(
    self,
    messages: list[dict[str, str]],
    *,
    model: str | None = None,
    temperature: float = 0.2,
    max_tokens: int = 1024,
) -> Iterator[str]:
    ...
```

- [ ] **Step 1: Write failing stream test**

Create `api/tests/test_gateway_stream.py`:

```python
from __future__ import annotations

from app.agents.gateway import AiGatewayAdapter
from app.config import Settings


def test_stub_chat_stream_chunks_concatenate() -> None:
    gateway = AiGatewayAdapter(
        Settings(
            pm_ai_gateway_mode="stub",
            pm_ai_gateway_model="stub-model",
        )
    )
    chunks = list(
        gateway.chat_stream([{"role": "user", "content": "hello stream"}])
    )
    assert len(chunks) >= 2
    assert "".join(chunks) == gateway.chat(
        [{"role": "user", "content": "hello stream"}]
    )["choices"][0]["message"]["content"]


def test_stub_chat_stream_empty_messages_raises() -> None:
    gateway = AiGatewayAdapter(Settings(pm_ai_gateway_mode="stub"))
    try:
        list(gateway.chat_stream([]))
        assert False, "expected error"
    except Exception as exc:  # AiGatewayError
        assert getattr(exc, "code", None) == "EMPTY_MESSAGES"
```

- [ ] **Step 2: Run — expect fail**

```bash
cd api && python -m pytest tests/test_gateway_stream.py -v
```

Expected: `AttributeError` / missing `chat_stream`.

- [ ] **Step 3: Implement `chat_stream`**

In `gateway.py`:

- Import `Iterator` from `typing`.
- `chat_stream`: validate messages; stub → `_stub_chat_stream`; live → `_live_chat_stream`.
- Stub: reuse `_stub_chat` full text; yield fixed-size chunks (e.g. 12 chars), never yield empty string.
- Live: POST with `"stream": true`; iterate httpx stream lines; parse `data: {json}` deltas; skip `[DONE]`; map HTTP failures to `AiGatewayError`. Prefer a small private helper so `_live_chat` stays intact.

Keep existing `chat()` / tests green.

- [ ] **Step 4: Prompt file**

Create `services/ai_engine/prompts/think_solo_turn.yaml`:

```yaml
id: think_solo_turn
system: |
  你是产品经理的思考助手（solo）。用简洁中文帮助澄清问题、目标、约束与下一步。
  不要编造未提供的事实；不确定时提出澄清问题。
```

(Agent loader lands in T2.2; file must exist now.)

- [ ] **Step 5: Run tests**

```bash
cd api && python -m pytest tests/test_gateway_stream.py tests/test_gateway.py -q
```

Expected: PASS

- [ ] **Step 6: Stop for human Pass**（Pass 后再 commit）

Suggested message: `feat(api): add AiGatewayAdapter.chat_stream and think prompt`

---

### Task T2.2: ThinkAgent + SSE messages API

**Files:**
- Create: `api/app/agents/think_agent.py`
- Modify: `api/app/agents/__init__.py`
- Modify: `api/app/api/v1/threads.py`
- Modify: `api/tests/test_threads.py`

**SSE events (spec §5):** `meta` → `token*` → `done` | `error`

- [ ] **Step 1: Rewrite failing API tests**

Replace placeholder test; add failure + title cases:

```python
from __future__ import annotations

import json
from typing import Any, Iterator, List, Tuple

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
                payload = json.loads("\n".join(data_lines))
                events.append((event_name, payload))
            event_name = "message"
            data_lines = []
    if data_lines:
        events.append((event_name, json.loads("\n".join(data_lines))))
    return events


def test_post_message_sse_persists_assistant(client: TestClient) -> None:
    thread_id = client.post("/api/v1/threads", json={}).json()["id"]
    posted = client.post(
        f"/api/v1/threads/{thread_id}/messages",
        json={"content": "验证码改成 4 位"},
    )
    assert posted.status_code == 200
    assert "text/event-stream" in posted.headers.get("content-type", "")
    events = _parse_sse(posted.text)
    names = [name for name, _ in events]
    assert "meta" in names
    assert "token" in names
    assert names[-1] == "done"
    done = events[-1][1]
    detail = client.get(f"/api/v1/threads/{thread_id}").json()
    roles = [m["role"] for m in detail["messages"]]
    assert roles[-2:] == ["user", "assistant"]
    assert detail["messages"][-1]["content"] == done["content"]
    assert "占位" not in detail["messages"][-1]["content"]


def test_post_message_gateway_error_keeps_user_only(
    client: TestClient, monkeypatch
) -> None:
    from app.agents import gateway as gateway_mod

    def boom(*_a, **_k) -> Iterator[str]:
        raise gateway_mod.AiGatewayError("GATEWAY_HTTP", "forced failure")
        yield  # pragma: no cover

    monkeypatch.setattr(
        gateway_mod.AiGatewayAdapter, "chat_stream", boom
    )
    thread_id = client.post("/api/v1/threads", json={}).json()["id"]
    posted = client.post(
        f"/api/v1/threads/{thread_id}/messages",
        json={"content": "会失败"},
    )
    assert posted.status_code == 200
    events = _parse_sse(posted.text)
    assert events[-1][0] == "error"
    detail = client.get(f"/api/v1/threads/{thread_id}").json()
    assert [m["role"] for m in detail["messages"]] == ["user"]


def test_rule_title_on_default_thread(client: TestClient) -> None:
    thread_id = client.post("/api/v1/threads", json={}).json()["id"]
    long_text = "这是一段用来截断标题的足够长的用户输入内容一二三四五六七八九十"
    client.post(
        f"/api/v1/threads/{thread_id}/messages",
        json={"content": long_text},
    )
    detail = client.get(f"/api/v1/threads/{thread_id}").json()
    assert detail["title"] != "新对话"
    assert len(detail["title"]) <= 31  # 30 + optional ellipsis


def test_empty_message_content(client: TestClient) -> None:
    thread_id = client.post("/api/v1/threads", json={}).json()["id"]
    response = client.post(
        f"/api/v1/threads/{thread_id}/messages",
        json={"content": "  "},
    )
    assert response.status_code == 400
    assert response.json()["detail"] == "EMPTY_CONTENT"
```

Keep `test_create_and_list_thread`, `test_patch_picked`, `test_thread_not_found`.

- [ ] **Step 2: Run — expect fail**

```bash
cd api && python -m pytest tests/test_threads.py::test_post_message_sse_persists_assistant -v
```

Expected: still 201 JSON or missing SSE.

- [ ] **Step 3: Implement ThinkAgent**

`api/app/agents/think_agent.py`:

- Load YAML from repo-relative `services/ai_engine/prompts/think_solo_turn.yaml` (resolve via Path relative to project root / known `api` parent).
- `turn_stream(gateway, history: list[{role,content}], user_text: str) -> Iterator[str]`
- Build `[system] + history + user`; yield from `gateway.chat_stream(...)`.

- [ ] **Step 4: Rewrite `post_thread_message` as SSE**

In `threads.py`:

- Remove `PLACEHOLDER_ASSISTANT`.
- Helper `_sse(event, data) -> str` formatting.
- Flow:
  1. Validate content; 400 if empty.
  2. Insert user; if title == `新对话`, set truncated title; commit; refresh ids.
  3. `StreamingResponse` generator:
     - yield `meta`
     - for delta in ThinkAgent…: yield `token`; accumulate
     - on success: insert assistant; commit; yield `done`
     - on `AiGatewayError`: yield `error` (no assistant insert)
- Use a DB session pattern safe for generator (open session in generator or pass committed ids and new session for assistant insert — prefer **new session in generator after user commit** to avoid detached issues).
- Response media type `text/event-stream`; status 200.

- [ ] **Step 5: Run API + gateway tests**

```bash
cd api && python -m pytest tests/test_threads.py tests/test_gateway_stream.py tests/test_thread_models.py -q
```

Expected: PASS

- [ ] **Step 6: Stop for human Pass**

Suggested message: `feat(api): stream ThinkAgent replies over threads messages SSE`

---

### Task T2.3: Web SSE client + `/think` wiring

**Files:**
- Create: `web/src/lib/think/sse.ts`
- Create: `web/src/lib/think/sse.test.ts`
- Modify: `web/src/lib/think/types.ts`
- Modify: `web/src/lib/think/client.ts`
- Modify: `web/src/lib/think/index.ts`
- Modify: `web/src/components/think/think-workspace.tsx`
- Modify: `docs/superpowers/plans/2026-11-05-pm-ai-workbench-p0-pipeline.md`
- Modify: `docs/superpowers/specs/2026-11-17-think-t2-agent-sse-design.md` status → Accepted + plan link

- [ ] **Step 1: Failing SSE parse test**

```ts
import { describe, expect, it } from "vitest"
import { parseSseBlock } from "./sse"

describe("parseSseBlock", () => {
  it("parses event and JSON data", () => {
    const parsed = parseSseBlock("event: token\ndata: {\"delta\":\"你好\"}\n")
    expect(parsed).toEqual({ event: "token", data: { delta: "你好" } })
  })
})
```

- [ ] **Step 2: Implement parser + types + client**

Types for `SseMeta` / `SseToken` / `SseDone` / `SseError`.

`postThreadMessage(id, content, handlers)`:

- `fetch` with `NEXT_PUBLIC_API_BASE`, method POST, JSON body, read `response.body` with `ReadableStream` + incremental SSE split on blank lines.
- Call `onMeta` / `onToken` / `onDone` / `onError`.
- Non-SSE 4xx: throw `ApiError` as today (empty content).

- [ ] **Step 3: Wire workspace**

- On send: optional optimistic user bubble; drive assistant from tokens; on `done` set message id + refresh threads list; on `error` toast and drop in-progress assistant.
- Update title from `meta`/`done` when present.
- Keep picked / create-need / rail behavior.

- [ ] **Step 4: Run web tests + tsc**

```bash
cd web && npm test -- src/lib/think --reporter=dot && npx tsc --noEmit
```

Expected: PASS

- [ ] **Step 5: Docs**

Pipeline Wave T:

```markdown
> T2 spec: [`../specs/2026-11-17-think-t2-agent-sse-design.md`](../specs/2026-11-17-think-t2-agent-sse-design.md)  
> T2 plan: [`2026-11-17-think-t2-agent-sse.md`](./2026-11-17-think-t2-agent-sse.md)
```

Mark T1 checkbox done if not already; leave T2 unchecked until implementation Pass.

Spec header → `Accepted` + plan link.

- [ ] **Step 6: Stop for human Pass**

Suggested message: `feat(web): consume threads message SSE in /think`

---

## Acceptance checklist

| # | Check | Task |
|---|-------|------|
| 1 | stub stream chunks concat | T2.1 G1 |
| 2 | SSE meta/token/done + assistant persisted | T2.2 A2' |
| 3 | gateway error → error event, user only | T2.2 A2e |
| 4 | EMPTY_CONTENT still 400 JSON | T2.2 A5 |
| 5 | default title truncated | T2.2 T |
| 6 | `/think` typing UI + refresh durable | T2.3 |
| 7 | no placeholder string anywhere in send path | T2.2–T2.3 |

---

## Spec coverage self-review

| Spec section | Plan task |
|--------------|-----------|
| §3 chat_stream | T2.1 |
| §4 ThinkAgent + prompt + title rule | T2.2 |
| §5 SSE contract | T2.2 |
| §6 frontend | T2.3 |
| §7 tests | T2.1–T2.3 |
| §8 micro-tasks | this plan |
| No Delta/retrieve/name_thread LLM | Global Constraints |

No TBD placeholders.
