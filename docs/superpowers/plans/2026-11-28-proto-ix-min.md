# Proto-Ix-min Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship FE preview interpreter for `elements[].interactions[]` (navigate / setUiState / showToast), stub h5(+admin) fixtures with main+error paths, and canvas Edit|Preview + Reset — no server preview API.

**Architecture:** Approach A — pure FE `runClickActions` mutates canvas view state only. Interactions travel in existing ProtoDocument JSONB. Stub generate writes sample interactions; normalize drops illegal actions. Preview mode disables AI dock / props PATCH / manual 四态切换.

**Tech Stack:** Next.js · TypeScript · Vitest · Tailwind · FastAPI stub fixture · pytest

**Spec:** [`../specs/2026-11-28-proto-ix-min-design.md`](../specs/2026-11-28-proto-ix-min-design.md)

## Global Constraints

- Action whitelist only: `navigate` · `setUiState` · `showToast`
- Mount: `elements[].interactions[]` with `trigger: "click"`
- No preview session API / Redis cursor / openOverlay / interaction editor / AI-generated interactions
- No `any` in FE; ≤500 lines/file; Tailwind only
- Human Pass gate：每 Task 结束停止；**Pass 前不 commit**
- Pass 输出：改动文件、自动化结果、冒烟、建议 commit

## File map

| Path | Responsibility |
|------|----------------|
| `web/src/lib/proto/types.ts` | `Interaction` / `Action` / `CanvasMode`; extend `ProtoElement`, `CanvasViewState` |
| `web/src/lib/proto/api-doc.ts` | `normalizeInteractions` + element passthrough |
| `web/src/lib/proto/interactions.ts` | `runClickActions` + preview toast constants |
| `web/src/lib/proto/interactions.test.ts` | Vitest for interpreter |
| `web/src/lib/proto/index.ts` | re-export |
| `api/app/agents/proto_fixture.py` | h5 main+error(+return); admin showToast |
| `api/tests/test_proto_ix.py` | pytest fixture interactions |
| `web/src/components/proto-canvas/canvas-workspace.tsx` | Edit\|Preview\|Reset; toast; wire preview click; disable mutators |
| `web/src/components/proto-canvas/phone-stage.tsx` | optional: pass mode / preview handler |
| `web/src/components/proto-canvas/element-view.tsx` | preview click vs select |
| `web/src/components/proto-canvas/frame-tree-stage.tsx` | forward preview handler if needed |

### Locked constants

| Name | Value |
|------|--------|
| Navigate miss toast | `无法跳转` |
| Main path | `el-btn` → `navigate` → `page-home` |
| Error path | `el-tip` → `setUiState` → `"error"` |
| Return path | `el-home-text` → `navigate` → `page-login` |
| Optional toast (h5) | optional on a control; admin: `el-admin-btn` → `showToast` message `已创建任务（预览）` |
| Reset | `pageIndex: 0`, `uiState: "default"`, `previewToast: null` |
| Canvas modes | `"edit"` \| `"preview"` |

---

### Task Ix.1: Types + normalize + `runClickActions` + Vitest

**Files:**
- Modify: `web/src/lib/proto/types.ts`
- Modify: `web/src/lib/proto/api-doc.ts`
- Create: `web/src/lib/proto/interactions.ts`
- Create: `web/src/lib/proto/interactions.test.ts`
- Modify: `web/src/lib/proto/index.ts`

**Interfaces:**
- Produces:
  - `type CanvasMode = "edit" | "preview"`
  - `type ProtoAction = { kind: "navigate"; pageId: string } \| { kind: "setUiState"; uiState: UiState } \| { kind: "showToast"; message: string }`
  - `type ProtoInteraction = { trigger: "click"; actions: ProtoAction[] }`
  - `ProtoElement.interactions?: ProtoInteraction[]`
  - `CanvasViewState`: add `canvasMode: CanvasMode`, `previewToast: string | null`
  - `normalizeInteractions(raw: unknown): ProtoInteraction[] | undefined`
  - `type PreviewCtx = { pageIndex: number; uiState: UiState; previewToast: string | null }`
  - `type PreviewPatch = Partial<PreviewCtx>`
  - `runClickActions(doc: ProtoDocument, actions: ProtoAction[], ctx: PreviewCtx): PreviewPatch`
  - `NAVIGATE_MISS_TOAST = "无法跳转"`

- [x] **Step 1: Write failing Vitest**

Create `web/src/lib/proto/interactions.test.ts`:

```typescript
import { describe, expect, it } from "vitest"
import { NAVIGATE_MISS_TOAST, runClickActions } from "./interactions"
import type { ProtoDocument } from "./types"

const doc = (): ProtoDocument => ({
  needId: "d1",
  version: 1,
  status: "explore",
  fidelity: "L2",
  viewport: { w: 375, h: 812 },
  pages: [
    { id: "page-login", name: "登录页", order: 0 },
    { id: "page-home", name: "首页", order: 1 },
  ],
  elements: [],
  changes: [],
})

const ctx0 = {
  pageIndex: 0,
  uiState: "default" as const,
  previewToast: null as string | null,
}

describe("runClickActions", () => {
  it("navigates to matching pageId", () => {
    const patch = runClickActions(
      doc(),
      [{ kind: "navigate", pageId: "page-home" }],
      ctx0
    )
    expect(patch.pageIndex).toBe(1)
  })

  it("setUiState updates uiState", () => {
    const patch = runClickActions(
      doc(),
      [{ kind: "setUiState", uiState: "error" }],
      ctx0
    )
    expect(patch.uiState).toBe("error")
  })

  it("bad pageId toasts and keeps pageIndex", () => {
    const patch = runClickActions(
      doc(),
      [{ kind: "navigate", pageId: "missing" }],
      ctx0
    )
    expect(patch.pageIndex).toBeUndefined()
    expect(patch.previewToast).toBe(NAVIGATE_MISS_TOAST)
  })

  it("showToast sets previewToast", () => {
    const patch = runClickActions(
      doc(),
      [{ kind: "showToast", message: "你好" }],
      ctx0
    )
    expect(patch.previewToast).toBe("你好")
  })

  it("runs actions in order", () => {
    const patch = runClickActions(
      doc(),
      [
        { kind: "navigate", pageId: "page-home" },
        { kind: "showToast", message: "已跳转" },
      ],
      ctx0
    )
    expect(patch.pageIndex).toBe(1)
    expect(patch.previewToast).toBe("已跳转")
  })
})
```

Also add a normalize smoke in the same file (or sibling) importing `normalizeApiProtoDocument`:

```typescript
import { normalizeApiProtoDocument } from "./api-doc"

it("normalize keeps legal interactions and drops unknown kind", () => {
  const n = normalizeApiProtoDocument({
    needId: "n",
    version: 1,
    status: "explore",
    fidelity: "L2",
    viewport: { w: 375, h: 812 },
    pages: [{ id: "page-login", name: "登录", order: 0 }],
    elements: [
      {
        id: "el-btn",
        pageId: "page-login",
        name: "登录",
        role: "button",
        docClauseId: null,
        props: { text: "登录" },
        interactions: [
          {
            trigger: "click",
            actions: [
              { kind: "navigate", pageId: "page-home" },
              { kind: "fly", to: "mars" },
            ],
          },
        ],
      },
    ],
    changes: [],
  })
  expect(n.elements[0]?.interactions?.[0]?.actions).toEqual([
    { kind: "navigate", pageId: "page-home" },
  ])
})
```

- [x] **Step 2: Run tests — expect FAIL**

```bash
cd web && npx vitest run src/lib/proto/interactions.test.ts
```

Expected: FAIL (module / exports missing).

- [x] **Step 3: Implement types + normalize + interpreter**

`types.ts` — add:

```typescript
export type CanvasMode = "edit" | "preview"

export type ProtoAction =
  | { kind: "navigate"; pageId: string }
  | { kind: "setUiState"; uiState: UiState }
  | { kind: "showToast"; message: string }

export type ProtoInteraction = {
  trigger: "click"
  actions: ProtoAction[]
}
```

Extend `ProtoElement` with `interactions?: ProtoInteraction[]`.

Extend `CanvasViewState`:

```typescript
export type CanvasViewState = {
  pageIndex: number
  selectedElementId: string | null
  uiState: UiState
  fidelity: ProtoFidelity
  rightTab: RightTab
  aiOpen: boolean
  canvasMode: CanvasMode
  previewToast: string | null
}
```

`interactions.ts`:

```typescript
import type { ProtoAction, ProtoDocument, UiState } from "./types"

export const NAVIGATE_MISS_TOAST = "无法跳转"

export type PreviewCtx = {
  pageIndex: number
  uiState: UiState
  previewToast: string | null
}

export type PreviewPatch = Partial<PreviewCtx>

export const runClickActions = (
  doc: ProtoDocument,
  actions: ProtoAction[],
  ctx: PreviewCtx
): PreviewPatch => {
  let pageIndex = ctx.pageIndex
  let uiState = ctx.uiState
  let previewToast = ctx.previewToast
  let pageChanged = false
  let uiChanged = false
  let toastChanged = false

  for (const action of actions) {
    if (action.kind === "navigate") {
      const idx = doc.pages.findIndex((p) => p.id === action.pageId)
      if (idx < 0) {
        previewToast = NAVIGATE_MISS_TOAST
        toastChanged = true
        continue
      }
      pageIndex = idx
      pageChanged = true
      continue
    }
    if (action.kind === "setUiState") {
      uiState = action.uiState
      uiChanged = true
      continue
    }
    if (action.kind === "showToast") {
      previewToast = action.message
      toastChanged = true
    }
  }

  const patch: PreviewPatch = {}
  if (pageChanged) patch.pageIndex = pageIndex
  if (uiChanged) patch.uiState = uiState
  if (toastChanged) patch.previewToast = previewToast
  return patch
}
```

`api-doc.ts` — add `normalizeInteractions` and attach on each element:

```typescript
const normalizeInteractions = (
  raw: unknown
): ProtoInteraction[] | undefined => {
  if (!Array.isArray(raw)) return undefined
  const out: ProtoInteraction[] = []
  for (const item of raw) {
    const row = asRecord(item)
    if (row.trigger !== "click") continue
    const actionsRaw = Array.isArray(row.actions) ? row.actions : []
    const actions: ProtoAction[] = []
    for (const a of actionsRaw) {
      const act = asRecord(a)
      if (act.kind === "navigate" && typeof act.pageId === "string") {
        actions.push({ kind: "navigate", pageId: act.pageId })
        continue
      }
      if (
        act.kind === "setUiState" &&
        (act.uiState === "default" ||
          act.uiState === "empty" ||
          act.uiState === "error" ||
          act.uiState === "loading")
      ) {
        actions.push({ kind: "setUiState", uiState: act.uiState })
        continue
      }
      if (act.kind === "showToast" && typeof act.message === "string") {
        actions.push({ kind: "showToast", message: act.message })
      }
    }
    if (actions.length > 0) {
      out.push({ trigger: "click", actions })
    }
  }
  return out.length > 0 ? out : undefined
}
```

In element map, after `props`:

```typescript
...(normalizeInteractions(el.interactions)
  ? { interactions: normalizeInteractions(el.interactions) }
  : {}),
```

(Prefer call once into a local `const interactions = normalizeInteractions(el.interactions)`.)

`index.ts`:

```typescript
export {
  NAVIGATE_MISS_TOAST,
  runClickActions,
} from "./interactions"
export type { PreviewCtx, PreviewPatch } from "./interactions"
```

- [x] **Step 4: Run Vitest + tsc**

```bash
cd web && npx vitest run src/lib/proto/interactions.test.ts && npx tsc --noEmit
```

Expected: PASS.

- [x] **Step 5: Stop for human Pass**

冒烟：无 UI 亦可；确认类型与单测。  
建议 commit：`feat(web): proto interactions types and runClickActions`

**Do not commit until Pass.**

---

### Task Ix.2: Stub fixture + pytest

**Files:**
- Modify: `api/app/agents/proto_fixture.py`
- Create: `api/tests/test_proto_ix.py`

**Interfaces:**
- Consumes: existing `build_stub_document` / generate API
- Produces: h5 elements with locked interactions; admin `el-admin-btn` showToast

- [x] **Step 1: Write failing pytest**

Create `api/tests/test_proto_ix.py` (reuse `_attach` + stub gateway pattern from `test_proto_gen_plus.py`):

```python
from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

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


def _attach(client: TestClient, title: str = "Ix") -> str:
    thread_id = client.post("/api/v1/threads", json={"title": title}).json()["id"]
    client.patch(f"/api/v1/threads/{thread_id}", json={"picked": ["点A"]})
    return client.post(
        f"/api/v1/threads/{thread_id}/attach-need",
        json={"title": title, "biz_code": "main_app"},
    ).json()["need_id"]


def _el(doc: dict, el_id: str) -> dict:
    return next(e for e in doc["elements"] if e["id"] == el_id)


def test_h5_stub_has_main_and_error_interactions(client: TestClient) -> None:
    need_id = _attach(client)
    doc = client.post(f"/api/v1/needs/{need_id}/proto/generate").json()["proto"][
        "document"
    ]
    btn = _el(doc, "el-btn")
    tip = _el(doc, "el-tip")
    home = _el(doc, "el-home-text")
    assert btn["interactions"] == [
        {
            "trigger": "click",
            "actions": [{"kind": "navigate", "pageId": "page-home"}],
        }
    ]
    assert tip["interactions"] == [
        {
            "trigger": "click",
            "actions": [{"kind": "setUiState", "uiState": "error"}],
        }
    ]
    assert home["interactions"] == [
        {
            "trigger": "click",
            "actions": [{"kind": "navigate", "pageId": "page-login"}],
        }
    ]


def test_admin_stub_has_toast_interaction(client: TestClient) -> None:
    need_id = _attach(client, "IxAdmin")
    doc = client.post(
        f"/api/v1/needs/{need_id}/proto/generate",
        json={"layoutIntent": "admin"},
    ).json()["proto"]["document"]
    btn = _el(doc, "el-admin-btn")
    assert btn["interactions"][0]["actions"][0]["kind"] == "showToast"
```

- [x] **Step 2: Run — expect FAIL**

```bash
cd api && .venv/bin/pytest tests/test_proto_ix.py -v
```

Expected: FAIL (KeyError / missing interactions).

- [x] **Step 3: Patch fixture**

In `_h5_document`, on `el-btn`:

```python
"interactions": [
    {
        "trigger": "click",
        "actions": [{"kind": "navigate", "pageId": page_home}],
    }
],
```

On `el-tip`:

```python
"interactions": [
    {
        "trigger": "click",
        "actions": [{"kind": "setUiState", "uiState": "error"}],
    }
],
```

On `el-home-text`:

```python
"interactions": [
    {
        "trigger": "click",
        "actions": [{"kind": "navigate", "pageId": page_login}],
    }
],
```

In `_admin_document`, on `el-admin-btn`:

```python
"interactions": [
    {
        "trigger": "click",
        "actions": [
            {"kind": "showToast", "message": "已创建任务（预览）"}
        ],
    }
],
```

- [x] **Step 4: Run pytest PASS**

```bash
cd api && .venv/bin/pytest tests/test_proto_ix.py -v
```

- [x] **Step 5: Stop for human Pass**

冒烟：generate h5 响应 JSON 含上述 interactions。  
建议 commit：`feat(api): stub proto interactions for h5 and admin`

**Do not commit until Pass.**

---

### Task Ix.3: Canvas Edit | Preview | Reset

**Files:**
- Modify: `web/src/components/proto-canvas/canvas-workspace.tsx`
- Modify: `web/src/components/proto-canvas/element-view.tsx`
- Modify: `web/src/components/proto-canvas/phone-stage.tsx` (forward handler if signature changes)
- Modify: `web/src/components/proto-canvas/frame-tree-stage.tsx` (same)

**Interfaces:**
- Consumes: `runClickActions`, `ProtoElement.interactions`, extended `CanvasViewState`
- Produces: mode toggle UI; preview click path; reset; disabled mutators in preview

- [x] **Step 1: Extend initial view state**

In `canvas-workspace.tsx` `useState<CanvasViewState>`:

```typescript
canvasMode: "edit",
previewToast: null,
```

- [x] **Step 2: Toolbar — 编辑 | 预览 | 重置**

Near fidelity / page header controls, add:

```tsx
<div className="flex items-center gap-1" role="group" aria-label="画布模式">
  <Button
    type="button"
    size="sm"
    variant={view.canvasMode === "edit" ? "default" : "outline"}
    aria-pressed={view.canvasMode === "edit"}
    onClick={() =>
      setView((c) => ({ ...c, canvasMode: "edit" }))
    }
  >
    编辑
  </Button>
  <Button
    type="button"
    size="sm"
    variant={view.canvasMode === "preview" ? "default" : "outline"}
    aria-pressed={view.canvasMode === "preview"}
    onClick={() =>
      setView((c) => ({
        ...c,
        canvasMode: "preview",
        selectedElementId: null,
        aiOpen: false,
      }))
    }
  >
    预览
  </Button>
  <Button
    type="button"
    size="sm"
    variant="outline"
    disabled={view.canvasMode !== "preview"}
    aria-label="重置预览"
    onClick={() =>
      setView((c) => ({
        ...c,
        pageIndex: 0,
        uiState: "default",
        previewToast: null,
      }))
    }
  >
    重置
  </Button>
</div>
```

Toast strip (near phone stage):

```tsx
{view.previewToast ? (
  <p
    role="status"
    className="rounded-md bg-zinc-900/90 px-3 py-1.5 text-xs text-white"
  >
    {view.previewToast}
  </p>
) : null}
```

- [x] **Step 3: Preview click vs select**

Prefer keeping `onSelect` for edit; add `onPreviewActivate?: (elementId: string) => void` through PhoneStage → FrameTreeStage → ElementView.

In `Target` / clickable wrapper of `element-view.tsx`:

```typescript
onClick={() => {
  if (canvasMode === "preview") {
    onPreviewActivate?.(element.id)
    return
  }
  onSelect(element.id)
}}
```

(Or pass a unified `onActivate` from workspace that branches.)

Workspace preview handler:

```typescript
const handlePreviewActivate = (elementId: string) => {
  const el = doc.elements.find((e) => e.id === elementId)
  const actions = el?.interactions?.find((i) => i.trigger === "click")?.actions
  if (!actions?.length) {
    setView((c) => ({ ...c, previewToast: "无交互" }))
    return
  }
  const patch = runClickActions(doc, actions, {
    pageIndex: view.pageIndex,
    uiState: view.uiState,
    previewToast: view.previewToast,
  })
  setView((c) => ({ ...c, ...patch }))
}
```

- [x] **Step 4: Disable mutators in preview**

- AI dock: disable submit / hide when `canvasMode === "preview"` (or `pointer-events-none` + `aria-disabled`)
- Right panel props PATCH / hand edit: no-op or controls disabled
- Undo button: disabled in preview
- 四态 toolbar: show current `uiState` but `disabled={view.canvasMode === "preview"}` on buttons (跟随展示、禁用手动切换)
- Page list click: allowed in preview (jump pages manually OK) OR only via navigate — **allow page list** so Reset/调试不堵

- [x] **Step 5: `npx tsc --noEmit` PASS**

```bash
cd web && npx tsc --noEmit
```

- [x] **Step 6: Stop for human Pass**

人工冒烟 I1–I5：

| ID | 操作 |
|----|------|
| I1 | generate h5 → 预览 → 点「登录」→ 进首页 |
| I2 | 预览 → 点底部 tip → uiState error 强调 |
| I3 | 重置 → 页 0 + default + toast 清 |
| I4 | 编辑改文案 → 预览仍见新文案 |
| I5 | 编辑态 AI / 手改 / Undo 仍可用 |

建议 commit：`feat(web): canvas edit preview mode for proto interactions`

**Do not commit until Pass.**

---

### Task Ix.4: Docs closeout

**Files:**
- Modify: `docs/superpowers/specs/2026-11-28-proto-ix-min-design.md` — 状态 Accepted + 实现计划链接
- Modify: `docs/superpowers/plans/2026-11-28-proto-ix-min.md` — 勾选完成
- Modify: `docs/superpowers/plans/2026-11-28-phase1-follow-on.md` — W2 进度

- [x] **Step 1: Ensure design status Accepted + plan link**
- [x] **Step 2: After Ix.1–3 Pass, check plan boxes + follow-on W2 row**
- [x] **Step 3: Stop for Pass** — commit `docs(proto): close Proto-Ix-min plan`（awaiting Pass）

---

## Spec coverage

| Spec | Task |
|------|------|
| Interaction / Action DSL + normalize | Ix.1 |
| `runClickActions` + 坏 pageId toast | Ix.1 |
| stub h5 主/异/返回 + admin toast | Ix.2 |
| 编辑 \| 预览 + 重置 | Ix.3 |
| 预览禁 AI/手改/四态手切 | Ix.3 |
| I1–I5 | Ix.3 冒烟 |
| Docs | Ix.4 |

## Placeholder scan

无 TBD；无服务端预览 API；toast 文案 `无法跳转` 已锁；fixture 元素 id 已锁。
