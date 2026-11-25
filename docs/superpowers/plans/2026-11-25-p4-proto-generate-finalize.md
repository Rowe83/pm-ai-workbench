# P.4 Proto Generate + Finalize Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Persist `ProtoDocument` per Need, sync-generate explore drafts (stub fixture or live LLM), GET/PATCH the DSL, finalize to gate Doc, and wire NeedChat + `/design` for API Needs.

**Architecture:** Approach A — single `protos` row with JSONB `document` (camelCase, matching `web/src/lib/proto/types.ts`). `proto_service.generate` upserts explore + sets `proto_ready` + inserts NeedChat `proto` card. Finalize flips `status`/`proto_final`. NL patch is out of scope (P.4.b); AI dock disabled on API canvas.

**Tech Stack:** FastAPI · SQLAlchemy 2 · Alembic · Pydantic · pytest · Next.js · TypeScript · Tailwind

**Spec:** [`../specs/2026-11-25-p4-proto-generate-finalize-design.md`](../specs/2026-11-25-p4-proto-generate-finalize-design.md)

## Global Constraints

- No NL `proto/patch`, no SSE generate, no「回探索」, no DocAgent/Package
- Document JSON shape: **camelCase** (`needId`, `version`, `status`, `fidelity`, `viewport`, `pages`, `elements`, `changes`) — same as FE `ProtoDocument`
- Error codes: `NO_DECISION` (400), `PROTO_NOT_FOUND` (404), `PROTO_FINAL` (403), `NEED_NOT_FOUND` (404)
- Generate always inserts a NeedChat `proto` message; never emit D.3 `PROTO_STUB` text again for `gen_proto`
- Explore regenerate allowed (version+1); final regenerate → 403 `PROTO_FINAL`
- Stub mode: fixed fixture DSL; live: `AiGatewayAdapter` + validate + ≤2 schema retries
- Prompts only under `services/ai_engine/prompts/`; no long hard-coded system prompts in agents
- Human Pass gate (`.cursorrules` §5): stop after each task; **no commit until Pass**; use `/usr/local/bin/git` if needed
- Pass 输出必含：改动文件、自动化结果、逐步冒烟、需人工补充处、建议 commit
- Frontend: no `any`; files ≤500 lines; Tailwind only

## File map

| Path | Responsibility |
|------|----------------|
| `api/app/models/proto.py` | `Proto` + `ProtoStatus` |
| `api/alembic/versions/20261125_0009_protos.py` | migration |
| `api/app/schemas/proto.py` | document + ProtoOut + patch body |
| `api/app/agents/proto_fixture.py` | stub `ProtoDocument` dict factory |
| `api/app/agents/proto_agent.py` | stub/live generate |
| `services/ai_engine/prompts/proto_generate.yaml` | live system prompt |
| `api/app/services/proto_service.py` | generate / get / patch / finalize |
| `api/app/api/v1/protos.py` | routes under `/needs/{id}/proto*` |
| `api/app/api/v1/router.py` | include |
| `api/app/services/need_messages.py` | wire `gen_proto` / `finalize_proto` |
| `api/tests/test_proto.py` | pytest |
| `web/src/lib/needs/types.ts` + `client.ts` + `index.ts` | proto HTTP |
| `web/src/components/need-workspace/api-need-chat-stream.tsx` | canvas link on proto card |
| `web/src/components/need-workspace/api-need-chat-composer.tsx` | 定稿原型 shortcut |
| `web/src/components/need-workspace/api-need-workspace.tsx` | command routing if needed |
| `web/src/components/proto-canvas/canvas-workspace.tsx` | API vs mock load/save/finalize |
| Pipeline + this plan checkboxes | P.4.4 |

### Locked constants

| Name | Value |
|------|--------|
| Migration | `20261125_0009`; `down_revision="20261124_0008"` |
| Proto card summary | `探索稿 v{version} · {page_count} 屏`（finalize 卡可用 `已定稿 v{version} · {page_count} 屏`） |
| Finalize keyword | `定稿原型` |
| `client_command` | add `finalize_proto` |
| Viewport | `{ "w": 375, "h": 812 }` |
| Fidelity default | `"L2"` |

---

### Task P.4.1: Model + stub generate + GET + pytest

**Files:**
- Create: `api/app/models/proto.py`
- Create: `api/alembic/versions/20261125_0009_protos.py`
- Modify: `api/app/models/__init__.py`
- Create: `api/app/schemas/proto.py`
- Create: `api/app/agents/proto_fixture.py`
- Create: `api/app/agents/proto_agent.py`
- Create: `services/ai_engine/prompts/proto_generate.yaml` (minimal system block for live)
- Create: `api/app/services/proto_service.py`
- Create: `api/app/api/v1/protos.py`
- Modify: `api/app/api/v1/router.py`
- Create: `api/tests/test_proto.py`

**Interfaces:**
- Produces:
  - `class ProtoStatus(str, enum.Enum): explore | final`
  - `class Proto` table `protos`
  - `def build_stub_document(need_id: str, version: int) -> dict`
  - `class ProtoAgent: def generate(self, *, need_id: str, version: int, decided: list) -> dict`
  - `def generate_proto(db, need_id: str) -> tuple[Proto, NeedMessage]`  # raises NeedNotFound|NoDecision|ProtoFinal
  - `def get_proto(db, need_id: str) -> Proto`  # raises NeedNotFound|ProtoNotFound
  - Routes: `POST /needs/{id}/proto/generate`, `GET /needs/{id}/proto`

- [ ] **Step 1: Write failing tests**

Create `api/tests/test_proto.py` (core cases for this task):

```python
from __future__ import annotations

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.models.need import Need


def _attach(client: TestClient, title: str = "登录改版") -> str:
    thread_id = client.post("/api/v1/threads", json={"title": title}).json()["id"]
    client.patch(f"/api/v1/threads/{thread_id}", json={"picked": ["点A"]})
    return client.post(
        f"/api/v1/threads/{thread_id}/attach-need",
        json={"title": title, "biz_code": "main_app"},
    ).json()["need_id"]


def test_generate_requires_decision(client: TestClient, db_session: Session) -> None:
    # create need without decision via POST /needs
    need = client.post(
        "/api/v1/needs",
        json={"name": "无结论", "biz_code": "main_app"},
    ).json()
    res = client.post(f"/api/v1/needs/{need['id']}/proto/generate")
    assert res.status_code == 400
    assert res.json()["detail"] == "NO_DECISION"


def test_generate_stub_and_get(client: TestClient, db_session: Session) -> None:
    need_id = _attach(client)
    res = client.post(f"/api/v1/needs/{need_id}/proto/generate")
    assert res.status_code == 200
    body = res.json()
    assert body["proto"]["status"] == "explore"
    assert body["proto"]["version"] == 1
    assert body["proto"]["document"]["needId"] == need_id
    assert body["proto"]["document"]["pages"]
    assert body["message"]["role"] == "proto"
    assert "探索稿 v1" in body["message"]["content"]
    assert body["message"]["meta"]["command"] == "gen_proto"
    assert body["message"]["meta"]["version"] == 1

    need = db_session.get(Need, need_id)
    assert need is not None
    assert need.proto_ready is True
    assert need.proto_final is False

    got = client.get(f"/api/v1/needs/{need_id}/proto")
    assert got.status_code == 200
    assert got.json()["version"] == 1


def test_regenerate_bumps_version(client: TestClient) -> None:
    need_id = _attach(client)
    client.post(f"/api/v1/needs/{need_id}/proto/generate")
    res = client.post(f"/api/v1/needs/{need_id}/proto/generate")
    assert res.status_code == 200
    assert res.json()["proto"]["version"] == 2


def test_get_missing_proto_404(client: TestClient) -> None:
    need_id = _attach(client)
    assert client.get(f"/api/v1/needs/{need_id}/proto").status_code == 404
```

Force stub gateway in tests (same pattern as think tests: `PM_AI_GATEWAY_MODE=stub` + clear settings cache) via autouse fixture.

- [ ] **Step 2: Run tests — expect FAIL**

Run: `cd api && python -m pytest tests/test_proto.py -v`  
Expected: import/404 failures

- [ ] **Step 3: Model + migration**

`Proto` model: UUID id, need_id FK unique CASCADE, status enum native_enum=False, version int, document JSON, timestamps.  
Migration `20261125_0009` revises `20261124_0008`. Export in `models/__init__.py`.

- [ ] **Step 4: Schemas + fixture + agent + service + routes**

`build_stub_document(need_id, version)` returns dict with ≥1 page, ≥1 element, empty or one system change, `status="explore"`, `fidelity="L2"`, viewport 375×812.

`ProtoAgent.generate`: if settings gateway mode stub → fixture; else load yaml system prompt, `gateway.chat`, parse JSON, validate required keys (`needId`,`version`,`status`,`pages`,`elements`), retry ≤2.

`generate_proto(db, need_id)`:
1. Load Need or NeedNotFound
2. Load Decision by need_id or NoDecision
3. Existing Proto with status final → ProtoFinal
4. version = existing.version+1 if row else 1
5. doc = agent.generate(...)
6. Upsert Proto row; set need.proto_ready=True
7. Insert NeedMessage role=proto content=`探索稿 v{version} · {n} 屏` meta=`{command, version}`
8. commit; return proto, message

HTTP map exceptions → status codes above.  
`GET` wraps `get_proto`.

Register router prefix `/needs` with paths `/{need_id}/proto/generate` and `/{need_id}/proto`.

- [ ] **Step 5: Run tests — expect PASS**

`python -m pytest tests/test_proto.py -v`

- [ ] **Step 6: Stop for Pass gate — do not commit**

Suggested commit after Pass: `feat(api): add proto generate and get`

---

### Task P.4.2: PATCH + finalize + NeedChat commands

**Files:**
- Modify: `api/app/services/proto_service.py`
- Modify: `api/app/api/v1/protos.py`
- Modify: `api/app/schemas/proto.py`
- Modify: `api/app/services/need_messages.py`
- Modify: `api/app/schemas/need_message.py` (allow `finalize_proto` on `client_command`)
- Modify: `api/tests/test_proto.py`
- Modify: `api/tests/test_need_messages.py` (gen_proto no longer stub sentence)

**Interfaces:**
- Produces:
  - `def patch_proto(db, need_id, document: dict) -> Proto`
  - `def finalize_proto(db, need_id) -> tuple[Proto, NeedMessage|None]`
  - NeedChat: `gen_proto` → `generate_proto`; `finalize_proto` → `finalize_proto`
  - Keywords add `定稿原型` → `finalize_proto`

- [ ] **Step 1: Extend failing tests**

Add to `test_proto.py`:

```python
def test_finalize_and_block_regenerate(client: TestClient, db_session: Session) -> None:
    need_id = _attach(client)
    client.post(f"/api/v1/needs/{need_id}/proto/generate")
    fin = client.post(f"/api/v1/needs/{need_id}/proto/finalize")
    assert fin.status_code == 200
    assert fin.json()["proto"]["status"] == "final"
    need = db_session.get(Need, need_id)
    assert need is not None and need.proto_final is True
    assert client.post(f"/api/v1/needs/{need_id}/proto/generate").status_code == 403
    assert client.post(f"/api/v1/needs/{need_id}/proto/finalize").status_code == 200  # idempotent


def test_patch_explore_ok_final_forbidden(client: TestClient) -> None:
    need_id = _attach(client)
    doc = client.post(f"/api/v1/needs/{need_id}/proto/generate").json()["proto"]["document"]
    doc["elements"][0]["props"]["text"] = "改过的标题"
    ok = client.patch(
        f"/api/v1/needs/{need_id}/proto",
        json={"document": doc},
    )
    assert ok.status_code == 200
    assert ok.json()["document"]["elements"][0]["props"]["text"] == "改过的标题"
    client.post(f"/api/v1/needs/{need_id}/proto/finalize")
    bad = client.patch(
        f"/api/v1/needs/{need_id}/proto",
        json={"document": doc},
    )
    assert bad.status_code == 403


def test_needchat_gen_proto_not_stub(client: TestClient) -> None:
    need_id = _attach(client)
    res = client.post(
        f"/api/v1/needs/{need_id}/messages",
        json={"content": "生成原型", "client_command": "gen_proto"},
    )
    assert res.status_code == 200
    user, reply = res.json()["messages"]
    assert reply["role"] == "proto"
    assert "后续波次接入" not in reply["content"]
    assert client.get(f"/api/v1/needs/{need_id}/proto").status_code == 200


def test_needchat_finalize_command(client: TestClient) -> None:
    need_id = _attach(client)
    client.post(f"/api/v1/needs/{need_id}/proto/generate")
    res = client.post(
        f"/api/v1/needs/{need_id}/messages",
        json={"content": "定稿原型", "client_command": "finalize_proto"},
    )
    assert res.status_code == 200
    assert res.json()["messages"][1]["role"] in ("proto", "system")
```

Update any existing test that still expects `PROTO_STUB`.

- [ ] **Step 2: RED then implement patch/finalize/NeedChat wiring**

`post_need_message` for `gen_proto`: call `generate_proto`, return `(user_msg, proto_card)` — user message still inserted; avoid double proto card (generate already inserts card → **lock behavior**:  
**Option locked:** NeedChat `gen_proto` path calls `generate_proto` which inserts proto card; `post_need_message` inserts user then returns `(user, that_proto_message)` without a second stub. Do **not** insert an extra assistant.

For `finalize_proto`: insert user; call `finalize_proto` service (which inserts optional finalize card); return `(user, finalize_card_or_system)`.

Idle / `gen_doc` unchanged (`gen_doc` still stub OK).

- [ ] **Step 3: GREEN — pytest test_proto + test_need_messages**

- [ ] **Step 4: Stop for Pass — do not commit**

Suggested: `feat(api): add proto patch finalize and needchat generate`

---

### Task P.4.3: FE clients + NeedChat UI + canvas API wiring

**Files:**
- Modify: `web/src/lib/needs/types.ts`, `client.ts`, `index.ts`
- Modify: `api-need-chat-stream.tsx`, `api-need-chat-composer.tsx`, `api-need-workspace.tsx` as needed
- Modify: `web/src/components/proto-canvas/canvas-workspace.tsx` (and small extracts if >500 lines)
- Optional: `web/src/lib/proto/api-doc.ts` helpers for empty/error states

**Interfaces:**
- `generateProto(needId)`, `getProto(needId)`, `patchProto(needId, document)`, `finalizeProtoApi(needId)`
- Canvas: if `getNeed(needId)` succeeds → API mode; else fall back to existing Mock `buildProtoDocument`

- [ ] **Step 1: Types + client**

```typescript
export type ProtoStatus = "explore" | "final"
export type ProtoDocumentApi = {
  needId: string
  version: number
  status: ProtoStatus
  fidelity: "L1" | "L2" | "L3"
  viewport: { w: number; h: number }
  pages: Array<{ id: string; name: string; order: number }>
  elements: Array<{
    id: string
    pageId: string
    name: string
    role: string
    docClauseId: string | null
    note?: string
    props: Record<string, string | number | boolean | undefined>
  }>
  changes: Array<{
    id: string
    text: string
    kind: string
    scope: string
    source: "ai" | "prop" | "system"
    at: string
    by: string
  }>
}
export type ProtoOut = {
  need_id: string
  status: ProtoStatus
  version: number
  document: ProtoDocumentApi
  created_at: string
  updated_at: string
}
```

Align element `props` typing with existing `ElementProps` if possible (prefer reuse `ProtoDocument` from `@/lib/proto/types` for `document` field to avoid drift).

- [ ] **Step 2: NeedChat UI**

- Proto card: show content + Link「打开画布」→ `/design/{needId}`
- Composer shortcut「定稿原型」→ `{ content: "定稿原型", client_command: "finalize_proto" }`
- Ensure send path still uses `postNeedMessage` (server does real generate)

- [ ] **Step 3: Canvas API mode**

In `canvas-workspace.tsx`:

1. On mount: try `getNeed` + `getProto`; on success set API doc state; on 404 proto show empty CTA「回工作区生成原型」; on need 404 keep Mock path if `buildProtoDocument` works.
2. Property edits: debounce or on blur → `patchProto` with full document; ignore if status final.
3. Finalize button → `finalizeProtoApi`; refresh status; set read-only.
4. AI dock: if API mode, disable input + tip「自然语言改稿下一波（P.4.b）」.

Keep Mock finalize/generate for mock ids.

- [ ] **Step 4: `cd web && npx tsc --noEmit`**

- [ ] **Step 5: Stop for Pass — do not commit**

Suggested: `feat(web): wire proto API into NeedChat and canvas`

---

### Task P.4.4: Docs + pipeline + smoke closeout

**Files:**
- Modify: `docs/superpowers/plans/2026-11-05-pm-ai-workbench-p0-pipeline.md` — fill Task P.4 with links + checks
- Modify: spec header Accepted + plan link (if not already)
- Modify: this plan checkboxes after Passes

- [ ] **Step 1: Pipeline section**

```markdown
### Task P.4: Proto generate / patch / finalize

> Spec: [`../specs/2026-11-25-p4-proto-generate-finalize-design.md`](../specs/2026-11-25-p4-proto-generate-finalize-design.md)  
> Plan: [`2026-11-25-p4-proto-generate-finalize.md`](./2026-11-25-p4-proto-generate-finalize.md)  
> Note: NL patch = P.4.b（另开）

- [x] **Step 1:** protos + generate/GET + stub agent + pytest
- [x] **Step 2:** PATCH + finalize + NeedChat 真生成
- [x] **Step 3:** 画布 API 读写 + 定稿
- [x] **Step 4:** 停 · 等人审
```

Only check after respective Passes.

- [ ] **Step 2: Smoke checklist**

1. `alembic upgrade head`  
2. attach → messages gen_proto → GET proto 200  
3. open `/design/{id}` see pages  
4. edit prop → refresh persists  
5. finalize → regenerate 403  
6. no「后续波次接入」on proto card  

- [ ] **Step 3: Stop for Pass — docs commit after Pass**

`docs: mark P.4 proto generate finalize in pipeline`

---

## Spec coverage self-check

| Spec | Task |
|------|------|
| protos table + camelCase document | P.4.1 |
| generate + GET + stub fixture + proto card | P.4.1 |
| PATCH + finalize + PROTO_FINAL | P.4.2 |
| NeedChat gen/finalize commands | P.4.2 |
| Canvas read/write + dock disable | P.4.3 |
| Pipeline / acceptance | P.4.4 |

## Placeholder scan

- No TBD; patch deferred named P.4.b  
- Migration chain `0008` → `0009`  
- NeedChat double-card behavior locked in P.4.2  
