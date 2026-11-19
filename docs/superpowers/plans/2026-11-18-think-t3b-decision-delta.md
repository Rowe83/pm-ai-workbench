# Think T3.b Decision Delta Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** On attached `/think` threads, after each successful assistant SSE turn, persist a heuristic `role=delta` proposal and let the PM accept/reject it via a single thread API that updates Decision atomically.

**Architecture:** Extend message SSE with a trailing `proposal` event (only when `thread.need_id` is set). Delta content is JSON on `thread_messages`. Accept/reject routes call flush-only Decision helpers then update the message `status` in one commit. Frontend parses `proposal`, renders a card, and calls those routes.

**Tech Stack:** FastAPI · SQLAlchemy 2 · pytest · Next.js · TypeScript

**Spec:** [`../specs/2026-11-18-think-t3b-decision-delta-design.md`](../specs/2026-11-18-think-t3b-decision-delta-design.md)

## Global Constraints

- Only `/think` attached threads; no attach-to-existing; no `/make` NeedChat delta; no Agent structured proposal
- Do not change `token` / ThinkAgent text contract
- `_load_history` must keep excluding non user/assistant (delta never fed to model)
- Decision write + message `status` must share one transaction (add `commit: bool = True` to `accept_delta` / `reject_delta`)
- **Human Pass gate** (`.cursorrules` §5): stop after each task; no commit until Pass; use `write-tree`/`commit-tree` if `git commit --trailer` fails
- **Pass 输出必含人工冒烟**：改动文件列表、自动化结果、**逐步冒烟用例（操作 → 期望）**、需人工补充处、建议 commit；未列冒烟不得请 Pass
- No `any` on the front end

## File map

| Path | Responsibility |
|------|----------------|
| `api/app/models/thread.py` | `ThreadMessageRole.delta` |
| `api/app/services/delta_propose.py` | heuristic + build delta JSON payload |
| `api/app/services/delta_resolve.py` | accept/reject message → Decision + status |
| `api/app/services/decisions.py` | `accept_delta`/`reject_delta` gain `commit: bool = True` |
| `api/app/api/v1/threads.py` | SSE `proposal`; accept/reject-delta routes |
| `api/tests/test_delta_propose.py` | A1/A2/A6 |
| `api/tests/test_delta_resolve.py` | A3–A5 |
| `web/src/lib/think/types.ts` | delta role, `SseProposal`, DecisionOut reuse or local |
| `web/src/lib/think/client.ts` | parse proposal; accept/reject client |
| `web/src/components/think/thread-view.ts` | map delta messages into view model |
| `web/src/components/think/delta-card.tsx` | card UI |
| `web/src/components/think/chat-panel.tsx` | render delta + handlers |
| `web/src/components/think/think-workspace.tsx` | wire accept/reject |
| `docs/superpowers/plans/2026-11-05-pm-ai-workbench-p0-pipeline.md` | T3.b links |
| Spec header | Accepted + plan link |

---

### Task T3.b.1: role=delta + SSE proposal + pytest A1/A2/A6

**Files:**
- Modify: `api/app/models/thread.py`
- Create: `api/app/services/delta_propose.py`
- Modify: `api/app/api/v1/threads.py`
- Create: `api/tests/test_delta_propose.py`

- [ ] **Step 1: Write failing tests**

```python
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
    res = client.post(f"/api/v1/threads/{thread_id}/attach-need", json={})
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
    import uuid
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
```

- [ ] **Step 2: Run — expect fail**

```bash
cd api && python -m pytest tests/test_delta_propose.py -v
```

Expected: import/enum/route failures or missing `proposal`.

- [ ] **Step 3: Enum + heuristic helper**

In `api/app/models/thread.py` add `delta = "delta"` to `ThreadMessageRole`.

Create `api/app/services/delta_propose.py`:

```python
from __future__ import annotations

import json
import re
from typing import Any

_PUNCT = re.compile(r"[，。！？、；,.!?;：:\s]+")


def heuristic_delta_payload(user_text: str) -> dict[str, Any]:
    core = _PUNCT.sub(" ", user_text).strip()[:24]
    text = core or "（按你刚才的说法）"
    return {
        "decided": [{"text": text, "basis": "对话 · 刚刚"}],
        "pending": [],
        "status": "proposed",
    }


def dumps_delta_content(payload: dict[str, Any]) -> str:
    return json.dumps(payload, ensure_ascii=False)
```

- [ ] **Step 4: Persist + SSE proposal in `_think_event_stream`**

Pass `need_id: Optional[str]` into `_think_event_stream` from `post_thread_message` (`thread.need_id`).

After successful `_persist_assistant` and `done` yield, if `need_id`:

```python
payload = heuristic_delta_payload(user_text)
delta_id = _persist_delta(bind, thread_id, dumps_delta_content(payload))
yield _sse(
    "proposal",
    {
        "message_id": str(delta_id),
        "decided": payload["decided"],
        "pending": payload["pending"],
        "status": "proposed",
    },
)
```

Implement `_persist_delta` mirror of `_persist_assistant` with `role=ThreadMessageRole.delta`. On persist failure: yield SSE `error` `PROPOSAL_PERSIST_FAILED` **or** silently skip proposal (prefer yield error only if assistant already done is awkward for clients — **spec: assistant done already sent; if delta persist fails, log/skip proposal and do not fail the whole turn**). Plan choice: **skip proposal on delta persist failure** (assistant success stands); add a comment. Tests assume happy path.

Confirm `_load_history` still only `user`/`assistant` (no code change if already filtered).

- [ ] **Step 5: Run tests**

```bash
cd api && python -m pytest tests/test_delta_propose.py tests/test_threads.py tests/test_attach_need.py -q
```

Expected: PASS

- [ ] **Step 6: Stop for human Pass**

Include **人工冒烟** (API base `http://127.0.0.1:8091` unless overridden):

| # | 操作 | 期望 |
|---|------|------|
| S1 | 未挂 thread：`POST /threads` → `POST .../messages`（看 SSE） | 有 `meta`/`token`/`done`，**无** `proposal`；`GET` messages 无 `role=delta` |
| S2 | 挑点 + `attach-need` 后同 thread 再 `POST .../messages` | `done` 之后有 `event: proposal`；`message_id` 非空；`decided[].text` 来自用户句截断 |
| S3 | `GET /threads/{id}` | 恰有一条 `role=delta`，`content` JSON 含 `status=proposed`，id 与 proposal 一致 |
| S4 | 再发一条用户消息 | 再出现一条新 delta（条数 +1），旧卡仍在 |

Suggested commit message: `feat(api): emit think SSE proposal delta after attached turns`

---

### Task T3.b.2: accept/reject-delta + pytest A3–A5

**Files:**
- Modify: `api/app/services/decisions.py` (`commit: bool = True`)
- Create: `api/app/services/delta_resolve.py`
- Modify: `api/app/api/v1/threads.py`
- Create: `api/tests/test_delta_resolve.py`

- [ ] **Step 1: Write failing tests**

```python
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


def _attached_with_proposal(client: TestClient) -> tuple[str, str, str]:
    thread_id = client.post("/api/v1/threads", json={"title": "改结论"}).json()["id"]
    client.patch(f"/api/v1/threads/{thread_id}", json={"picked": ["点A"]})
    need_id = client.post(f"/api/v1/threads/{thread_id}/attach-need", json={}).json()[
        "need_id"
    ]
    posted = client.post(
        f"/api/v1/threads/{thread_id}/messages",
        json={"content": "把超时改成 60 秒"},
    )
    proposal = next(data for name, data in _parse_sse(posted.text) if name == "proposal")
    return thread_id, need_id, proposal["message_id"]


def test_accept_delta_updates_decision_and_message(client: TestClient) -> None:
    thread_id, need_id, mid = _attached_with_proposal(client)
    res = client.post(f"/api/v1/threads/{thread_id}/messages/{mid}/accept-delta")
    assert res.status_code == 200
    decision = res.json()
    texts = [row["text"] for row in decision["decided"]]
    assert any("超时" in t or "说法" in t or len(t) > 0 for t in texts)

    detail = client.get(f"/api/v1/threads/{thread_id}").json()
    msg = next(m for m in detail["messages"] if m["id"] == mid)
    assert json.loads(msg["content"])["status"] == "accepted"

    stored = client.get(f"/api/v1/needs/{need_id}/decision").json()
    assert stored["revision"] >= 1


def test_reject_delta_updates_rejected(client: TestClient) -> None:
    thread_id, need_id, mid = _attached_with_proposal(client)
    res = client.post(f"/api/v1/threads/{thread_id}/messages/{mid}/reject-delta")
    assert res.status_code == 200
    rejected = res.json()["rejected"]
    assert len(rejected) >= 1
    msg = next(
        m
        for m in client.get(f"/api/v1/threads/{thread_id}").json()["messages"]
        if m["id"] == mid
    )
    assert json.loads(msg["content"])["status"] == "rejected"


def test_accept_twice_conflict(client: TestClient) -> None:
    thread_id, _, mid = _attached_with_proposal(client)
    assert (
        client.post(f"/api/v1/threads/{thread_id}/messages/{mid}/accept-delta").status_code
        == 200
    )
    second = client.post(f"/api/v1/threads/{thread_id}/messages/{mid}/accept-delta")
    assert second.status_code == 409
    assert second.json()["detail"] == "ALREADY_RESOLVED"
```

- [ ] **Step 2: Run — expect fail**

```bash
cd api && python -m pytest tests/test_delta_resolve.py -v
```

- [ ] **Step 3: `commit` flag on decision helpers**

```python
def accept_delta(..., commit: bool = True) -> Decision:
    ...
    if not commit:
        db.flush()
        return decision
    db.commit()
    ...


def reject_delta(..., commit: bool = True) -> Decision:
    ...
    if not commit:
        db.flush()
        return decision
    db.commit()
    ...
```

Existing callers keep default `commit=True`.

- [ ] **Step 4: `delta_resolve` service + routes**

`api/app/services/delta_resolve.py`:

- Load message; validate thread ownership, `role=delta`, parse JSON, `status==proposed`.
- Load need + decision via `thread.need_id`; missing → `ValueError("NO_NEED")`.
- accept: `accept_delta(..., commit=False)` then set content status accepted, `db.commit()`.
- reject: `reject_delta(..., items=decided+pending, commit=False)` then status rejected, commit.
- Raise `ValueError("NOT_DELTA"|"ALREADY_RESOLVED"|"NO_NEED"|"EMPTY_DELTA"|"MESSAGE_NOT_FOUND")`.

Routes map ValueError → HTTP as in spec. Return `serialize_decision(row)`.

- [ ] **Step 5: Run tests**

```bash
cd api && python -m pytest tests/test_delta_resolve.py tests/test_delta_propose.py tests/test_decisions.py -q
```

Expected: PASS

- [ ] **Step 6: Stop for human Pass**

Include **人工冒烟**:

| # | 操作 | 期望 |
|---|------|------|
| S1 | 已挂 thread 发消息拿到 `proposal.message_id` → `POST .../messages/{mid}/accept-delta` | 200；Decision.decided 含该条文案；该消息 `status=accepted` |
| S2 | 另开一轮拿新 mid → `POST .../reject-delta` | 200；Decision.rejected 含该条；消息 `status=rejected`；decided 不因本条增加 |
| S3 | 对已 accepted/rejected 的 mid 再调 accept 或 reject | `409 ALREADY_RESOLVED` |
| S4 | 对 `role=assistant` 的 message id 调 accept-delta | `400 NOT_DELTA`（或等价） |

Suggested commit: `feat(api): accept or reject think delta messages into Decision`

---

### Task T3.b.3: Web SSE card + wiring + docs

**Files:**
- Modify: `web/src/lib/think/types.ts`
- Modify: `web/src/lib/think/client.ts`
- Modify: `web/src/lib/think/index.ts`
- Modify: `web/src/components/think/thread-view.ts`
- Create: `web/src/components/think/delta-card.tsx`
- Modify: `web/src/components/think/chat-panel.tsx`
- Modify: `web/src/components/think/think-workspace.tsx`
- Modify: `docs/superpowers/plans/2026-11-05-pm-ai-workbench-p0-pipeline.md`
- Modify: spec header already Accepted in docs task

- [ ] **Step 1: Types + SSE parse + client**

```ts
export type ThreadMessageRole = "user" | "assistant" | "system" | "delta"

export type DeltaStatus = "proposed" | "accepted" | "rejected"

export type DeltaItem = { text: string; basis?: string }

export type DeltaContent = {
  decided: DeltaItem[]
  pending: DeltaItem[]
  status: DeltaStatus
}

export type SseProposal = {
  message_id: string
  decided: DeltaItem[]
  pending: DeltaItem[]
  status: "proposed"
}

// PostThreadMessageHandlers += onProposal?: (p: SseProposal) => void
```

In `client.ts` parse `event: proposal`; call `onProposal`.

```ts
export const acceptDeltaMessage = (threadId: string, messageId: string) =>
  apiFetchJson<DecisionApi>(/* or inline type */ 
    `/api/v1/threads/${encodeURIComponent(threadId)}/messages/${encodeURIComponent(messageId)}/accept-delta`,
    { method: "POST", body: "{}" }
  )
// rejectDeltaMessage similarly
```

Reuse `DecisionApi` from `@/lib/needs` or define a minimal `DecisionOut` in think types — prefer import from `@/lib/needs` to avoid duplication.

- [ ] **Step 2: View model + DeltaCard**

Extend `ChatMessageView`:

```ts
export type ChatMessageView =
  | { id: string; role: "me" | "ai"; text: string }
  | {
      id: string
      role: "delta"
      decided: DeltaItem[]
      pending: DeltaItem[]
      status: DeltaStatus
    }
```

`toChatThreadView`: parse delta JSON; skip bare `system` or show as muted text (existing behavior: system currently mapped as `ai` — **keep system as non-delta**; map `system` → optional skip or ai; only `delta` → delta view). Current code maps all non-user to `ai` — change to:

- `user` → me
- `assistant` → ai
- `delta` → delta card fields
- `system` → skip or small system line (prefer **skip in chat stream** or keep as ai text; plan: **render system as muted ai text** to avoid regressing attach system message)

`DeltaCard` props: content + `onAccept` / `onReject` + `busy`.

- [ ] **Step 3: Workspace wiring**

- `onProposal`: append delta message to local `detail.messages`.
- Accept/reject handlers: call API → patch local message content status; toast on error.
- Pass handlers into `ChatPanel`.

- [ ] **Step 4: Verify**

```bash
cd web && npx tsc --noEmit && npm test -- src/lib/think --reporter=dot
```

Expected: PASS

Manual: attached thread send → card → accept → `/make` shows new decided line.

- [ ] **Step 5: Docs**

Pipeline Wave T:

```markdown
> T3.b spec: [`../specs/2026-11-18-think-t3b-decision-delta-design.md`](...)
> T3.b plan: [`2026-11-18-think-t3b-decision-delta.md`](...)

- [x] T3 attach-need …
- [ ] T3.b Decision delta（/think 启发式卡）
- [ ] T4 …
```

Check T3.b only after this task’s Pass+commit.

- [ ] **Step 6: Stop for human Pass**

Include **人工冒烟**（web + API 均已启动）:

| # | 操作 | 期望 |
|---|------|------|
| S1 | `/think` 打开**已挂**对话，发送一句会改结论的话 | 助手正文流式结束后出现 delta 卡（已定条目可见截断文案） |
| S2 | 点「✓ 全部收下」 | 卡态变为已收进；再进 `/make/{needId}` 结论区可见该条 |
| S3 | 另发一句 → 点「先不收」 | 卡态为已拒；`/make` decided 不增加该条 |
| S4 | 硬刷新 `/think/{id}` | 历史 delta 卡仍在，已决卡无按钮 |
| S5 | 打开**未挂**对话发消息 | 仅正文，无 delta 卡 |

Suggested commit: `feat(web): render think decision delta cards from SSE proposal`

---

## Acceptance checklist

| # | Check | Task |
|---|-------|------|
| 1 | Attached turn → proposal + delta row | T3.b.1 A1 |
| 2 | Unattached → no proposal | T3.b.1 A2 |
| 3 | History excludes delta | T3.b.1 A6 |
| 4 | accept/reject + 409 | T3.b.2 A3–A5 |
| 5 | Card UI + `/make` sees accept | T3.b.3 M1–M2 |
| 6 | token/ThinkAgent unchanged | regression threads tests |

---

## Spec coverage

| Spec | Plan |
|------|------|
| §3 role + JSON + heuristic | T3.b.1 |
| §4 SSE proposal | T3.b.1 |
| §5 accept/reject + atomic | T3.b.2 |
| §6 frontend | T3.b.3 |
| §7 tests | T3.b.1–3 |
| §8 micro-tasks | this plan |
| No attach-existing / no Agent structured | Global Constraints |

No TBD.
