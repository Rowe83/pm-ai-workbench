# Think T3 attach-need Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Atomically create a Need + Decision draft from a Think thread’s `picked` points via `POST /threads/{id}/attach-need`, and wire `/think`「生成需求」to that API then navigate to `/make/{needId}`.

**Architecture:** Service function orchestrates Need insert, `create_decision` (decided ← picked), thread `need_id`/`status=done`, optional system message — one DB transaction. HTTP route on threads router. Frontend restores create dialog and calls `attachNeed`; no SSE/delta changes.

**Tech Stack:** FastAPI · SQLAlchemy 2 · pytest · Next.js · TypeScript

**Spec:** [`../specs/2026-11-17-think-t3-attach-need-design.md`](../specs/2026-11-17-think-t3-attach-need-design.md)

## Global Constraints

- Create **new** Need only; no attach-to-existing; no Decision delta UI/SSE
- Gate: `picked` non-empty → else `400 NO_PICKED`
- Already attached → `409 ALREADY_ATTACHED`
- Do not use Mock `createNeedFromThread` as write path
- Do not change ThinkAgent / message SSE contract
- **Human Pass gate** (`.cursorrules` §5): stop after each task; no commit until Pass; then `write-tree`/`commit-tree` if git rejects `--trailer`
- No `any` on the front end

## File map

| Path | Responsibility |
|------|----------------|
| `api/app/schemas/thread.py` | `AttachNeedIn`, `AttachNeedOut` |
| `api/app/services/attach_need.py` | `attach_need_from_thread(db, thread, title?)` |
| `api/app/api/v1/threads.py` | `POST /{id}/attach-need` |
| `api/tests/test_attach_need.py` | A1–A4 |
| `web/src/lib/think/types.ts` | attach types |
| `web/src/lib/think/client.ts` | `attachNeed` |
| `web/src/lib/think/index.ts` | export |
| `web/src/components/think/think-workspace.tsx` | dialog + gates + navigate |
| `docs/superpowers/plans/2026-11-05-pm-ai-workbench-p0-pipeline.md` | Wave T T3 links / note |
| Spec header | Accepted + plan link |

---

### Task T3.1: attach-need API + pytest

**Files:**
- Modify: `api/app/schemas/thread.py`
- Create: `api/app/services/attach_need.py`
- Modify: `api/app/api/v1/threads.py`
- Create: `api/tests/test_attach_need.py`

- [ ] **Step 1: Write failing tests**

```python
from __future__ import annotations

from fastapi.testclient import TestClient


def _thread_with_picked(client: TestClient, points: list[str]) -> str:
    thread_id = client.post("/api/v1/threads", json={"title": "登录改版？"}).json()["id"]
    if points:
        client.patch(f"/api/v1/threads/{thread_id}", json={"picked": points})
    return thread_id


def test_attach_need_creates_need_and_decision(client: TestClient) -> None:
    thread_id = _thread_with_picked(client, ["点A", "点B"])
    res = client.post(
        f"/api/v1/threads/{thread_id}/attach-need",
        json={"title": "登录改版"},
    )
    assert res.status_code == 201
    body = res.json()
    assert body["need_id"].startswith("n_")
    assert body["decision_id"]
    assert body["thread"]["need_id"] == body["need_id"]
    assert body["thread"]["status"] == "done"

    detail = client.get(f"/api/v1/threads/{thread_id}").json()
    assert detail["need_id"] == body["need_id"]
    assert detail["status"] == "done"
    roles = [m["role"] for m in detail["messages"]]
    assert "system" in roles

    decision = client.get(f"/api/v1/needs/{body['need_id']}/decision").json()
    texts = [row["text"] for row in decision["decided"]]
    assert texts == ["点A", "点B"]
    assert decision["thread_id"] == thread_id


def test_attach_need_requires_picked(client: TestClient) -> None:
    thread_id = _thread_with_picked(client, [])
    res = client.post(f"/api/v1/threads/{thread_id}/attach-need", json={})
    assert res.status_code == 400
    assert res.json()["detail"] == "NO_PICKED"


def test_attach_need_already_attached(client: TestClient) -> None:
    thread_id = _thread_with_picked(client, ["点1"])
    first = client.post(f"/api/v1/threads/{thread_id}/attach-need", json={})
    assert first.status_code == 201
    second = client.post(f"/api/v1/threads/{thread_id}/attach-need", json={})
    assert second.status_code == 409
    assert second.json()["detail"] == "ALREADY_ATTACHED"


def test_attach_need_thread_not_found(client: TestClient) -> None:
    res = client.post(
        "/api/v1/threads/00000000-0000-0000-0000-000000000000/attach-need",
        json={},
    )
    assert res.status_code == 404
    assert res.json()["detail"] == "THREAD_NOT_FOUND"
```

- [ ] **Step 2: Run — expect fail**

```bash
cd api && python -m pytest tests/test_attach_need.py -v
```

Expected: 404 on route or missing handler.

- [ ] **Step 3: Schemas**

In `api/app/schemas/thread.py` add:

```python
class AttachNeedIn(BaseModel):
    title: Optional[str] = None


class AttachNeedOut(BaseModel):
    need_id: str
    decision_id: str
    thread: ThreadSummaryOut
```

- [ ] **Step 4: Service `attach_need_from_thread`**

Create `api/app/services/attach_need.py`:

- Raise ValueError with codes `NO_PICKED` / `ALREADY_ATTACHED` (router maps to HTTP).
- Normalize title: prefer arg, else `thread.title`; strip; remove trailing `?`/`？`; fallback `"未命名需求"`.
- `picked = [p.strip() for p in (thread.picked or []) if str(p).strip()]` — empty → `NO_PICKED`.
- If `thread.need_id`: `ALREADY_ATTACHED`.
- Create Need like `needs.create_need` (`secrets.token_hex`, `has_decision=True`).
- `create_decision(..., decided=[{"text": p} for p in picked], thread_id=str(thread.id))`.
- Set `thread.need_id`, `thread.status = ThreadStatus.done`, touch `updated_at`.
- Append system message: `已挂到需求「{need.name}」`.
- `db.flush()` as needed; **caller commits** or service commits once — match project style (prefer commit in route after service returns, or commit inside service consistently with `create_decision` helpers — check if `create_decision` commits; if it only flush, commit in route).

Inspect `create_decision` — if it does not commit, route should `db.commit()` once at end.

- [ ] **Step 5: Route**

```python
@router.post("/{thread_id}/attach-need", response_model=AttachNeedOut, status_code=201)
def attach_need(...):
    thread = _get_thread(db, thread_id)
    try:
        result = attach_need_from_thread(db, thread, title=payload.title)
    except ValueError as exc:
        code = str(exc)
        if code == "NO_PICKED":
            raise HTTPException(400, detail=code)
        if code == "ALREADY_ATTACHED":
            raise HTTPException(409, detail=code)
        raise
    db.commit()
    db.refresh(thread)
    return {"need_id": ..., "decision_id": ..., "thread": _serialize_summary(thread)}
```

Register path **before** overly greedy routes if any conflict (FastAPI matches static segments fine alongside `{thread_id}`).

- [ ] **Step 6: Run tests**

```bash
cd api && python -m pytest tests/test_attach_need.py tests/test_threads.py -q
```

Expected: PASS

- [ ] **Step 7: Stop for human Pass**

Suggested message: `feat(api): add threads attach-need to create Need and Decision`

---

### Task T3.2: Web wiring + docs

**Files:**
- Modify: `web/src/lib/think/types.ts`
- Modify: `web/src/lib/think/client.ts`
- Modify: `web/src/lib/think/index.ts`
- Modify: `web/src/components/think/think-workspace.tsx`
- Modify: `docs/superpowers/plans/2026-11-05-pm-ai-workbench-p0-pipeline.md`
- Modify: `docs/superpowers/specs/2026-11-17-think-t3-attach-need-design.md` (Accepted — may already be set in docs task)

- [ ] **Step 1: Types + client**

```ts
export type AttachNeedInput = { title?: string }
export type AttachNeedResult = {
  need_id: string
  decision_id: string
  thread: ThreadSummary
}

export const attachNeed = (id: string, input: AttachNeedInput = {}) =>
  apiFetchJson<AttachNeedResult>(
    `/api/v1/threads/${encodeURIComponent(id)}/attach-need`,
    { method: "POST", body: JSON.stringify(input) }
  )
```

(Use the same JSON helper pattern as other think client methods — not SSE.)

- [ ] **Step 2: Workspace UI**

- Restore Dialog (title input) for create flow (same pattern as pre-T1.3 Mock dialog).
- `handleOpenCreateNeed`:
  - if `detail.need_id` → `appToast.info` + optional navigate affordance to `/make/${need_id}`
  - else if `picked.length === 0` → toast 先挑点
  - else open dialog with default title from `detail.title` (strip trailing `?`)
- `handleConfirmCreate`: `attachNeed` → update local detail from `result.thread` → success toast → `router.push(/make/${need_id}?tab=decision)`
- Remove T3 toast-only handler.
- Header button + PickedBar `onCreateNeed` share the open/gate handler.
- Aside: if `needId`, show link to `/make/{id}` (minimal).

- [ ] **Step 3: tsc + think tests**

```bash
cd web && npx tsc --noEmit && npm test -- src/lib/think --reporter=dot
```

Expected: PASS (existing tests; no regression).

- [ ] **Step 4: Docs**

Wave T section add:

```markdown
> T3 spec: [`../specs/2026-11-17-think-t3-attach-need-design.md`](../specs/2026-11-17-think-t3-attach-need-design.md)  
> T3 plan: [`2026-11-17-think-t3-attach-need.md`](./2026-11-17-think-t3-attach-need.md)

- [x] T1 …
- [x] T2 …
- [ ] T3 attach-need（挂新需求；delta 另规格）
- [ ] T4 …
```

Leave T3 checkbox unchecked until T3.2 Pass+commit; or check only after implementation complete in this task’s final Pass.

- [ ] **Step 5: Stop for human Pass**

Suggested message: `feat(web): wire generate-need to attach-need API`

---

## Acceptance checklist

| # | Check | Task |
|---|-------|------|
| 1 | attach creates need+decision | T3.1 A1 |
| 2 | NO_PICKED / ALREADY_ATTACHED / 404 | T3.1 A2–A4 |
| 3 | `/think` dialog → `/make` | T3.2 M2 |
| 4 | No T3 toast; no Mock write | T3.2 |
| 5 | SSE send path unchanged | regression |

---

## Spec coverage

| Spec | Plan |
|------|------|
| §3 API | T3.1 |
| §4 frontend | T3.2 |
| §5 tests | T3.1–T3.2 |
| §6 micro-tasks | this plan |
| No delta / no attach-existing | Global Constraints |

No TBD.
