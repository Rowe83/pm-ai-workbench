# P.4.b Proto NL Patch Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add sync `POST /needs/{id}/proto/patch` that applies NL props patches server-side (stub/live), appends `document.changes` with `source=ai`, and enable the canvas AI dock for API Needs.

**Architecture:** Approach A — `ProtoPatchAgent` returns structured `{ props_patch, change_text, assistant_text }`; `proto_service.nl_patch` merges whitelist props into existing elements, prepends a Change, persists JSONB without bumping `version`. Hand-edit remains `PATCH /proto`. Final → 403 `PROTO_FINAL`.

**Tech Stack:** FastAPI · SQLAlchemy 2 · Pydantic · pytest · AiGatewayAdapter · Next.js · TypeScript · Tailwind

**Spec:** [`../specs/2026-11-25-p4b-proto-nl-patch-design.md`](../specs/2026-11-25-p4b-proto-nl-patch-design.md)

## Global Constraints

- Props-only; no tree_patch / branch / 回探索 / NeedChat cards / SSE
- Request camelCase: `message`, `focusElementId`, `pageId`
- Props whitelist: `text|color|background|borderColor|radius|fontsize|height|disabled`（含 `border`/`fontSize` 别名）
- `version` unchanged on NL patch (same as hand PATCH)
- Stub gateway mode must be pytest-stable without network
- Prompts only under `services/ai_engine/prompts/proto_patch.yaml`
- Human Pass gate (`.cursorrules` §5): stop after each task; **no commit until Pass**
- Pass 输出必含：改动文件、自动化结果、逐步冒烟、需人工补充处、建议 commit
- Frontend: no `any`; files ≤500 lines; Tailwind only
- Do **not** rename existing `ProtoPatchIn` (hand-edit body); NL body type = `ProtoNlPatchIn`

## File map

| Path | Responsibility |
|------|----------------|
| `api/app/schemas/proto.py` | `ProtoNlPatchIn`, `ProtoChangeOut`, `ProtoNlPatchOut` |
| `api/app/agents/proto_patch_agent.py` | stub/live structured patch |
| `services/ai_engine/prompts/proto_patch.yaml` | live system prompt |
| `api/app/services/proto_service.py` | `nl_patch` + merge helpers + exceptions |
| `api/app/api/v1/protos.py` | `POST /{need_id}/proto/patch` |
| `api/tests/test_proto_nl_patch.py` | pytest |
| `web/src/lib/needs/types.ts` | FE response types |
| `web/src/lib/needs/client.ts` + `index.ts` | `patchProtoNl` |
| `web/src/components/proto-canvas/use-canvas-proto.ts` | optional helper hook method |
| `web/src/components/proto-canvas/canvas-workspace.tsx` | wire dock submit in API mode |
| Pipeline + plan checkboxes | P.4.b.3 |

### Locked constants

| Name | Value |
|------|--------|
| Route | `POST /api/v1/needs/{need_id}/proto/patch` |
| Stub `assistant_text` | `已按你的描述调整了焦点元素样式。` |
| Stub `change_text` | `AI 调整了元素样式` |
| Stub props touch | set `background` to `#25a97a` on target element (chip「改成绿色」可观测) |
| Change `by` | `"AI"` |
| Change `source` | `"ai"` |
| Live self-correct | ≤1 retry after `PATCH_INVALID`-class parse errors |

---

### Task P.4.b.1: BE nl_patch + pytest

**Files:**
- Modify: `api/app/schemas/proto.py`
- Create: `api/app/agents/proto_patch_agent.py`
- Create: `services/ai_engine/prompts/proto_patch.yaml`
- Modify: `api/app/services/proto_service.py`
- Modify: `api/app/api/v1/protos.py`
- Create: `api/tests/test_proto_nl_patch.py`

**Interfaces:**
- `class ProtoNlPatchIn(BaseModel): message: str; focusElementId: Optional[str]=None; pageId: Optional[str]=None`
- `class ProtoChangeOut(BaseModel): id, text, kind, scope, source, at, by`
- `class ProtoNlPatchOut(BaseModel): proto: ProtoOut; change: ProtoChangeOut; assistant_text: str`
- `class PatchEmpty(Exception)` / `class PatchInvalid(Exception)` / `class PatchMessageRequired(Exception)`
- `def nl_patch(db, need_id, message, focus_element_id=None, page_id=None) -> tuple[Proto, dict, str]`  # proto, change, assistant_text
- `class ProtoPatchAgent: def patch(self, *, document, message, focus_element_id, page_id) -> dict`

- [x] **Step 1: Write failing tests**

Create `api/tests/test_proto_nl_patch.py`:

```python
from __future__ import annotations

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.agents import gateway as gateway_mod
from app.config import get_settings


@pytest.fixture(autouse=True)
def _force_stub_gateway(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("PM_AI_GATEWAY_MODE", "stub")
    get_settings.cache_clear()
    gateway_mod.get_ai_gateway.cache_clear()
    yield
    get_settings.cache_clear()
    gateway_mod.get_ai_gateway.cache_clear()


def _attach(client: TestClient, title: str = "NL改稿") -> str:
    thread_id = client.post("/api/v1/threads", json={"title": title}).json()["id"]
    client.patch(f"/api/v1/threads/{thread_id}", json={"picked": ["点A"]})
    return client.post(
        f"/api/v1/threads/{thread_id}/attach-need",
        json={"title": title, "biz_code": "main_app"},
    ).json()["need_id"]


def test_nl_patch_stub_updates_props_and_change(client: TestClient) -> None:
    need_id = _attach(client)
    gen = client.post(f"/api/v1/needs/{need_id}/proto/generate").json()["proto"]
    el_id = gen["document"]["elements"][0]["id"]
    version_before = gen["version"]
    res = client.post(
        f"/api/v1/needs/{need_id}/proto/patch",
        json={"message": "改成绿色", "focusElementId": el_id},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["proto"]["version"] == version_before
    props = next(
        e["props"] for e in body["proto"]["document"]["elements"] if e["id"] == el_id
    )
    assert props.get("background") == "#25a97a"
    assert body["change"]["source"] == "ai"
    assert body["change"]["by"] == "AI"
    assert body["assistant_text"]
    assert body["proto"]["document"]["changes"][0]["source"] == "ai"
    got = client.get(f"/api/v1/needs/{need_id}/proto")
    assert got.json()["document"]["elements"][0]["props"].get("background") == "#25a97a"


def test_nl_patch_final_403(client: TestClient) -> None:
    need_id = _attach(client)
    client.post(f"/api/v1/needs/{need_id}/proto/generate")
    client.post(f"/api/v1/needs/{need_id}/proto/finalize")
    res = client.post(
        f"/api/v1/needs/{need_id}/proto/patch",
        json={"message": "改成绿色", "focusElementId": "el-h1"},
    )
    assert res.status_code == 403
    assert res.json()["detail"] == "PROTO_FINAL"


def test_nl_patch_empty_message_400(client: TestClient) -> None:
    need_id = _attach(client)
    client.post(f"/api/v1/needs/{need_id}/proto/generate")
    res = client.post(
        f"/api/v1/needs/{need_id}/proto/patch",
        json={"message": "   "},
    )
    assert res.status_code == 400
    assert res.json()["detail"] == "PATCH_MESSAGE_REQUIRED"


def test_nl_patch_unknown_focus_falls_back_or_empty(client: TestClient) -> None:
    need_id = _attach(client)
    client.post(f"/api/v1/needs/{need_id}/proto/generate")
    # Stub ignores unknown focus and patches first element of page — must still 200
    res = client.post(
        f"/api/v1/needs/{need_id}/proto/patch",
        json={"message": "改成绿色", "focusElementId": "does-not-exist"},
    )
    assert res.status_code == 200
    assert res.json()["change"]["source"] == "ai"
```

- [x] **Step 2: Run tests — expect FAIL**

```bash
cd api && .venv/bin/pytest tests/test_proto_nl_patch.py -q
```

Expected: collection/route missing or 404/405 on `/proto/patch`.

- [x] **Step 3: Schemas**

Append to `api/app/schemas/proto.py` (keep existing `ProtoPatchIn`):

```python
class ProtoNlPatchIn(BaseModel):
    message: str
    focusElementId: Optional[str] = None
    pageId: Optional[str] = None


class ProtoChangeOut(BaseModel):
    id: str
    text: str
    kind: str
    scope: str
    source: str
    at: str
    by: str


class ProtoNlPatchOut(BaseModel):
    proto: ProtoOut
    change: ProtoChangeOut
    assistant_text: str
```

- [x] **Step 4: Prompt + ProtoPatchAgent**

Create `services/ai_engine/prompts/proto_patch.yaml`:

```yaml
system: |
  You patch an existing ProtoDocument by returning JSON only:
  {"props_patch":{"<elementId>":{"text":"...","color":"...","background":"...","radius":9,"fontsize":14,"height":40,"disabled":false}},"change_text":"...","assistant_text":"..."}
  Only whitelist prop keys. Only existing element ids. No tree edits. No markdown.
```

Create `api/app/agents/proto_patch_agent.py`:

- Reuse yaml `system:` block parsing pattern from `proto_agent.py` (extract shared helper **only if** trivial copy is worse; YAGNI: copy small parser).
- Stub algorithm:
  1. Resolve target element: `focus_element_id` if present in `document.elements`; else first element on `pageId` page; else first element overall.
  2. Return `props_patch={id: {"background": "#25a97a"}}`, fixed `change_text` / `assistant_text` from locked constants.
- Live: `gateway.chat` with document summary + message; `json.loads`; require keys `props_patch`, `change_text`, `assistant_text`; on failure one corrective user message then raise.

- [x] **Step 5: Service merge + route**

In `proto_service.py` add exceptions +:

```python
_PROP_KEYS = frozenset({"text", "color", "background", "radius", "fontsize", "height", "disabled"})

def _filter_props(raw: Any) -> dict[str, Any]:
    if not isinstance(raw, dict):
        return {}
    out: dict[str, Any] = {}
    for key, value in raw.items():
        if key not in _PROP_KEYS:
            continue
        out[key] = value
    return out

def nl_patch(
    db: Session,
    need_id: str,
    *,
    message: str,
    focus_element_id: str | None = None,
    page_id: str | None = None,
) -> Tuple[Proto, dict[str, Any], str]:
    text = (message or "").strip()
    if not text:
        raise PatchMessageRequired()
    need = db.get(Need, need_id)
    if need is None:
        raise NeedNotFound()
    row = db.scalars(select(Proto).where(Proto.need_id == need_id)).first()
    if row is None:
        raise ProtoNotFound()
    if row.status == ProtoStatus.final:
        raise ProtoFinal()
    document = dict(row.document or {})
    agent_out = ProtoPatchAgent().patch(
        document=document,
        message=text,
        focus_element_id=focus_element_id,
        page_id=page_id,
    )
    props_patch = agent_out.get("props_patch") or {}
    elements = list(document.get("elements") or [])
    by_id = {e.get("id"): e for e in elements if isinstance(e, dict) and e.get("id")}
    applied = 0
    touched_name = ""
    for el_id, raw_props in props_patch.items():
        target = by_id.get(el_id)
        if target is None:
            continue
        filtered = _filter_props(raw_props)
        if not filtered:
            continue
        old = target.get("props") if isinstance(target.get("props"), dict) else {}
        target["props"] = {**old, **filtered}
        applied += 1
        touched_name = str(target.get("name") or el_id)
    if applied == 0:
        raise PatchEmpty()
    change = {
        "id": f"ch-ai-{uuid.uuid4().hex[:10]}",
        "text": str(agent_out.get("change_text") or "AI 调整了元素样式"),
        "kind": "视觉",
        "scope": touched_name or "画布",
        "source": "ai",
        "at": "刚刚",
        "by": "AI",
    }
    changes = list(document.get("changes") or [])
    document["changes"] = [change, *changes]
    document["elements"] = elements
    row.document = document
    flag_modified(row, "document")
    db.add(row)
    db.commit()
    db.refresh(row)
    return row, change, str(agent_out.get("assistant_text") or "")
```

Use `sqlalchemy.orm.attributes.flag_modified` so JSONB mutation persists.

Route in `protos.py` (**register near other `/proto/*` POSTs**):

```python
@router.post("/{need_id}/proto/patch", response_model=ProtoNlPatchOut)
def post_nl_patch_proto(need_id: str, payload: ProtoNlPatchIn, db: Session = Depends(get_db)) -> dict:
    try:
        row, change, assistant_text = nl_patch(
            db,
            need_id,
            message=payload.message,
            focus_element_id=payload.focusElementId,
            page_id=payload.pageId,
        )
    except NeedNotFound as exc:
        raise HTTPException(status_code=404, detail="NEED_NOT_FOUND") from exc
    except ProtoNotFound as exc:
        raise HTTPException(status_code=404, detail="PROTO_NOT_FOUND") from exc
    except ProtoFinal as exc:
        raise HTTPException(status_code=403, detail="PROTO_FINAL") from exc
    except PatchMessageRequired as exc:
        raise HTTPException(status_code=400, detail="PATCH_MESSAGE_REQUIRED") from exc
    except PatchEmpty as exc:
        raise HTTPException(status_code=400, detail="PATCH_EMPTY") from exc
    except PatchInvalid as exc:
        raise HTTPException(status_code=400, detail="PATCH_INVALID") from exc
    return {
        "proto": ProtoOut.model_validate(serialize_proto(row)),
        "change": change,
        "assistant_text": assistant_text,
    }
```

- [x] **Step 6: GREEN**

```bash
cd api && .venv/bin/pytest tests/test_proto_nl_patch.py tests/test_proto.py -q
```

Expected: all pass.

- [x] **Step 7: Stop for Pass — do not commit**

Suggested after Pass: `feat(api): add proto NL patch endpoint`

---

### Task P.4.b.2: FE client + AI dock wiring

**Files:**
- Modify: `web/src/lib/needs/types.ts`
- Modify: `web/src/lib/needs/client.ts`
- Modify: `web/src/lib/needs/index.ts`
- Modify: `web/src/components/proto-canvas/canvas-workspace.tsx`
- Optionally: `web/src/components/proto-canvas/use-canvas-proto.ts` if extract keeps workspace <500 lines

- [x] **Step 1: Types + client**

```typescript
export type ProtoChangeApi = {
  id: string
  text: string
  kind: string
  scope: string
  source: "ai" | "prop" | "system"
  at: string
  by: string
}

export type ProtoNlPatchOut = {
  proto: ProtoOut
  change: ProtoChangeApi
  assistant_text: string
}

export type ProtoNlPatchBody = {
  message: string
  focusElementId?: string | null
  pageId?: string | null
}

export const patchProtoNl = (needId: string, body: ProtoNlPatchBody) =>
  apiFetch<ProtoNlPatchOut>(
    `/api/v1/needs/${encodeURIComponent(needId)}/proto/patch`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }
  )
```

Export from `index.ts`.

- [x] **Step 2: Canvas API dock**

In `canvas-workspace.tsx`:

1. Remove `nlDisabled={apiMode}` / P.4.b tip (or set `nlDisabled={final}` with tip「已定稿不可改」).
2. Replace API-mode AI early-return in `patchSelected` / dock `onSubmit`:

```typescript
onSubmit={(message) => {
  if (!selected) {
    appToast.info("先选中元素")
    return
  }
  if (final) {
    appToast.info("已定稿", "不可再改")
    return
  }
  if (apiMode) {
    void (async () => {
      try {
        const out = await patchProtoNl(needId, {
          message,
          focusElementId: selected.id,
          pageId: doc.pages[view.pageIndex]?.id ?? null,
        })
        setDoc(
          normalizeApiProtoDocument(
            needId,
            out.proto.status,
            out.proto.version,
            out.proto.document
          )
        )
        appToast.success(out.assistant_text || "已更新")
      } catch (error) {
        if (error instanceof ApiError && error.detail === "PROTO_FINAL") {
          appToast.info("已定稿", "不可再改")
          return
        }
        appToast.info("改稿失败", "请稍后再试")
      }
    })()
    return
  }
  const interpreted = interpretAiPatch(message, selected)
  // existing mock path...
}}
```

Import `patchProtoNl`, `ApiError`, `normalizeApiProtoDocument` as needed.

3. Ensure dock log still shows user message (existing AiDock behavior); optionally pass assistant reply into dock later — **YAGNI**: toast + document refresh enough for this task.

- [x] **Step 3: Typecheck**

```bash
cd web && npx tsc --noEmit
```

Expected: exit 0.

- [x] **Step 4: Manual smoke (API Need)**

1. `/design/{needId}` explore → select element → chip「改成绿色」→ background persists after refresh; change log shows AI entry.
2. Finalize → dock submit → toast / 403.
3. NeedChat: no new message from NL patch.

- [x] **Step 5: Stop for Pass — do not commit**

Suggested: `feat(web): enable canvas AI dock via proto NL patch`

---

### Task P.4.b.3: Docs + pipeline closeout

**Files:**
- Modify: `docs/superpowers/plans/2026-11-05-pm-ai-workbench-p0-pipeline.md` — add P.4.b subsection under Wave P (or note under P.4)
- Modify: this plan checkboxes after Passes
- Modify: spec header `Accepted` + plan link (if not already)

- [x] **Step 1: Pipeline**

```markdown
### Task P.4.b: Proto NL patch + AI dock

> Spec: [`../specs/2026-11-25-p4b-proto-nl-patch-design.md`](../specs/2026-11-25-p4b-proto-nl-patch-design.md)  
> Plan: [`2026-11-25-p4b-proto-nl-patch.md`](./2026-11-25-p4b-proto-nl-patch.md)

- [x] **Step 1:** `POST .../proto/patch` + stub agent + pytest
- [x] **Step 2:** 画布 AI dock 接线
- [x] **Step 3:** 停 · 等人审
```

- [x] **Step 2: Smoke checklist confirm**

1. stub pytest green — `test_proto_nl_patch` + `test_proto` **16 passed**  
2. chip green persists — P.4.b.2 FE 冒烟（`n_91aabac3`）  
3. final 403 — API + 画布 dock 禁用  
4. no NeedChat side effect — NL patch 不插卡  

- [x] **Step 3: Stop for Pass — docs commit after Pass**

`docs: mark P.4.b proto NL patch in pipeline`

---

## Spec coverage self-check

| Spec | Task |
|------|------|
| POST nl patch + camelCase body | P.4.b.1 |
| Server merge + changes source=ai | P.4.b.1 |
| Stub/live agent + prompt file | P.4.b.1 |
| final 403 / empty message | P.4.b.1 |
| FE dock enable + refresh | P.4.b.2 |
| Pipeline | P.4.b.3 |

## Placeholder scan

- No TBD; hand-edit `ProtoPatchIn` name preserved  
- Route `POST .../proto/patch` distinct from `PATCH .../proto`  
- Live self-correct capped at 1  
