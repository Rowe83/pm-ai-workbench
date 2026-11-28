# Proto-Edit Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add `POST .../proto/tree-patch` (NL subtree replace), `POST .../proto/undo` (single-step `previousSnapshot`), refresh snapshot on props NL patch, and canvas dock modes 样式/结构 + Undo.

**Architecture:** `ProtoTreePatchAgent` returns `{ targetNodeId, newSubtree, elementsDelta?, change_text, assistant_text }`; `proto_service` applies tree ops with Gen+ whitelist, strips nested snapshots when saving `previousSnapshot`. Props `nl_patch` shares the same snapshot helper. FE dock switches routes; Undo calls `/undo`.

**Tech Stack:** FastAPI · Pydantic · pytest · AiGatewayAdapter · Next.js · TypeScript · Tailwind

**Spec:** [`../specs/2026-11-28-proto-edit-design.md`](../specs/2026-11-28-proto-edit-design.md)

## Global Constraints

- No multi-step Undo/Redo, drag editor, DSL panel, auto intent, F03 multi-proto
- camelCase request bodies
- `version` unchanged on tree-patch / undo / props patch
- `PROTO_TREE_INVALID` → **HTTP 422**
- `PROTO_NO_TREE` / `PROTO_UNDO_EMPTY` → **HTTP 400**
- Prompts only under `services/ai_engine/prompts/`
- Human Pass gate：每 Task 结束停止；**Pass 前不 commit**
- Pass 输出：改动文件、自动化结果、冒烟、建议 commit
- Frontend: no `any`；≤500 行/文件；Tailwind only

## File map

| Path | Responsibility |
|------|----------------|
| `api/app/agents/proto_tree_ops.py` | pure helpers: strip snapshot, replace/remove node, apply elementsDelta |
| `api/app/agents/proto_tree_patch_agent.py` | stub/live agent |
| `services/ai_engine/prompts/proto_tree_patch.yaml` | live prompt |
| `api/app/services/proto_service.py` | `tree_patch`, `undo`, snapshot in `nl_patch` |
| `api/app/schemas/proto.py` | `ProtoTreePatchIn`, reuse `ProtoNlPatchOut` or alias |
| `api/app/api/v1/protos.py` | routes + error mapping |
| `api/tests/test_proto_edit.py` | pytest |
| `web/src/lib/proto/types.ts` | `previousSnapshot?` |
| `web/src/lib/proto/api-doc.ts` | normalize/omit nested snapshot |
| `web/src/lib/needs/client.ts` | `treePatchProto`, `undoProto` |
| `web/src/components/proto-canvas/canvas-ai-dock.tsx` | mode toggle + structure chips |
| `web/src/components/proto-canvas/use-canvas-proto.ts` | wire tree/undo |
| `web/src/components/proto-canvas/canvas-workspace.tsx` | Undo control + pass focusNodeId |

### Locked constants

| Name | Value |
|------|--------|
| Stub structure change | Replace first `section` title leaf text to `【结构已改】` or replace section id observable in tree |
| Stub `assistant_text` | `已按你的描述调整了页面结构。` |
| Stub `change_text` | `AI 调整了页面结构` |
| Undo change_text | `撤销上一次改稿` |
| Snapshot key | `previousSnapshot` |

---

### Task Edit.1: BE tree-patch + undo + props snapshot + pytest

**Files:**
- Create: `api/app/agents/proto_tree_ops.py`
- Create: `api/app/agents/proto_tree_patch_agent.py`
- Create: `services/ai_engine/prompts/proto_tree_patch.yaml`
- Modify: `api/app/services/proto_service.py`
- Modify: `api/app/schemas/proto.py`
- Modify: `api/app/api/v1/protos.py`
- Create: `api/tests/test_proto_edit.py`

**Interfaces:**
- `def strip_previous_snapshot(doc: dict) -> dict`
- `def with_previous_snapshot(current: dict) -> dict`  # sets previousSnapshot to strip(current)
- `def apply_tree_replace(tree, target_id, new_subtree) -> dict`
- `def apply_tree_remove(tree, target_id) -> dict`
- `class ProtoTreePatchAgent: def patch(...) -> dict`
- `def tree_patch(db, need_id, *, message, focus_node_id=None, focus_element_id=None, page_id=None) -> tuple`
- `def undo_proto(db, need_id) -> tuple`
- Exceptions: `ProtoNoTree`, `ProtoTreeInvalid`, `ProtoUndoEmpty` (+ existing)

- [ ] **Step 1: Write failing tests**

Create `api/tests/test_proto_edit.py` (reuse `_attach` + stub gateway fixture pattern from `test_proto_gen_plus.py`):

```python
def test_tree_patch_stub_and_undo(client):
    need_id = _attach(client, "Edit")
    client.post(f"/api/v1/needs/{need_id}/proto/generate", json={"layoutIntent": "h5"})
    before = client.get(f"/api/v1/needs/{need_id}/proto").json()["document"]
    assert before["pages"][0].get("tree")
    res = client.post(
        f"/api/v1/needs/{need_id}/proto/tree-patch",
        json={"message": "调整结构", "pageId": before["pages"][0]["id"]},
    )
    assert res.status_code == 200
    after = res.json()["proto"]["document"]
    assert after.get("previousSnapshot") is not None
    assert after["previousSnapshot"].get("previousSnapshot") in (None, {})
    # stub must change tree observably vs before
    assert after["pages"][0]["tree"] != before["pages"][0]["tree"]

    undo = client.post(f"/api/v1/needs/{need_id}/proto/undo")
    assert undo.status_code == 200
    restored = undo.json()["proto"]["document"]
    assert restored.get("previousSnapshot") in (None, {})
    assert restored["pages"][0]["tree"] == before["pages"][0]["tree"]

    empty = client.post(f"/api/v1/needs/{need_id}/proto/undo")
    assert empty.status_code == 400
    assert empty.json()["detail"] == "PROTO_UNDO_EMPTY"


def test_props_patch_sets_snapshot_undoable(client):
    need_id = _attach(client, "EditProps")
    gen = client.post(f"/api/v1/needs/{need_id}/proto/generate").json()["proto"]
    el_id = gen["document"]["elements"][0]["id"]
    # note element text/props before
    client.post(
        f"/api/v1/needs/{need_id}/proto/patch",
        json={"message": "改成绿色", "focusElementId": el_id},
    )
    doc = client.get(f"/api/v1/needs/{need_id}/proto").json()["document"]
    assert doc.get("previousSnapshot")
    client.post(f"/api/v1/needs/{need_id}/proto/undo")
    # background should revert from stub green if that was applied


def test_tree_patch_no_tree_400(client, db_session):
    # generate then strip trees from document in DB → tree-patch → PROTO_NO_TREE
    ...


def test_tree_patch_final_403(client):
    need_id = _attach(client)
    client.post(f"/api/v1/needs/{need_id}/proto/generate")
    client.post(f"/api/v1/needs/{need_id}/proto/finalize")
    res = client.post(
        f"/api/v1/needs/{need_id}/proto/tree-patch",
        json={"message": "x"},
    )
    assert res.status_code == 403
```

- [ ] **Step 2: Run tests — expect FAIL**

```bash
cd api && python -m pytest tests/test_proto_edit.py -v
```

- [ ] **Step 3: Implement `proto_tree_ops.py` + agent + prompt + service + schemas + routes**

Key behaviors:
- `strip_previous_snapshot`: deep copy without `previousSnapshot` key (or set null)
- Before assign `row.document` on nl_patch/tree_patch: `document = with_previous_snapshot(old_doc)` then apply mutations on working copy that still gets previousSnapshot from old
- Pattern:
  ```python
  old = copy.deepcopy(row.document or {})
  working = strip_previous_snapshot(old)
  # mutate working...
  working["previousSnapshot"] = strip_previous_snapshot(old)
  row.document = working
  ```
- Stub agent: find first `section` in page tree; set a leaf bind element's props.text to `【结构已改】` OR change section by replacing a title node — must make tree inequality true in test
- Live: prompt requires JSON shape; validate types via existing `ALL_TYPES` from `proto_validate`
- Delete root tree node → `ProtoTreeInvalid`
- Router map exceptions

- [ ] **Step 4: Run pytest**

```bash
cd api && python -m pytest tests/test_proto_edit.py tests/test_proto_gen_plus.py tests/test_proto_nl_patch.py tests/test_proto.py -v
```

Expected: PASS

- [ ] **Step 5: Stop for human Pass**

建议 commit：`feat(proto): tree-patch undo and previousSnapshot`

**Do not commit until Pass.**

---

### Task Edit.2: FE types + client + dock modes + Undo

**Files:**
- Modify: `web/src/lib/proto/types.ts` — `previousSnapshot?: ProtoDocument`（或精简类型避免循环：用 omit 工具类型）
- Modify: `web/src/lib/proto/api-doc.ts` — pass through previousSnapshot without nesting explosion
- Modify: `web/src/lib/needs/client.ts` — `treePatchProto`, `undoProto`
- Modify: `web/src/lib/needs/types.ts` if needed
- Modify: `web/src/components/proto-canvas/canvas-ai-dock.tsx`
- Modify: `web/src/components/proto-canvas/use-canvas-proto.ts`
- Modify: `web/src/components/proto-canvas/canvas-workspace.tsx`
- Optional: `frame-tree-stage.tsx` — select container sets `focusNodeId` in view state

**Types note:** Prefer

```typescript
export type ProtoDocument = {
  // ...existing
  previousSnapshot?: Omit<ProtoDocument, "previousSnapshot">
}
```

- [ ] **Step 1: Client helpers**

```typescript
export const treePatchProto = (
  needId: string,
  body: {
    message: string
    focusNodeId?: string
    focusElementId?: string
    pageId?: string
  }
) =>
  apiFetch<ProtoNlPatchOut>(
    `/api/v1/needs/${encodeURIComponent(needId)}/proto/tree-patch`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }
  )

export const undoProto = (needId: string) =>
  apiFetch<{ proto: ProtoOut; change?: ProtoChangeOut; assistant_text?: string }>(
    `/api/v1/needs/${encodeURIComponent(needId)}/proto/undo`,
    { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" }
  )
```

- [ ] **Step 2: Dock UX**

- Mode state: `"style" | "structure"` (default style)
- Structure disabled if current page has no `tree`
- Structure chips e.g. 「强调首个区块」「删焦点区块」（文案走 message）
- Submit: style → existing `onNlPatch`; structure → new `onTreePatch`
- Parent passes `focusNodeId` from view state when set; else omit

- [ ] **Step 3: Undo control**

- In workspace toolbar or dock footer: 撤销 button enabled when `doc.previousSnapshot` truthy
- Calls `undoProto` → refresh doc like patch

- [ ] **Step 4: `npx tsc --noEmit` PASS**

- [ ] **Step 5: Stop for human Pass**

冒烟：generate h5 → 结构模式改 → 画布变 → 撤销 → 再撤销失败；样式改绿 → 撤销。  
建议 commit：`feat(web): proto edit dock structure mode and undo`

**Do not commit until Pass.**

---

### Task Edit.3: Docs closeout

**Files:**
- Modify: `docs/superpowers/specs/2026-11-28-proto-edit-design.md` — 状态 Accepted + 实现计划链接
- Modify: `docs/superpowers/plans/2026-11-28-proto-edit.md` — 勾选完成
- Modify: `docs/superpowers/plans/2026-11-28-phase1-follow-on.md` — W0 Edit 规格勾选；W1 实现完成后可标进度

- [ ] **Step 1: Link plan + mark W0 Edit Accepted**
- [ ] **Step 2: After Edit.1–2 Pass, check plan boxes**
- [ ] **Step 3: Stop for Pass** — commit `docs(proto): close Proto-Edit plan`

---

## Spec coverage

| Spec | Task |
|------|------|
| tree-patch API + agent | Edit.1 |
| undo + previousSnapshot | Edit.1 |
| props snapshot refresh | Edit.1 |
| Dock modes + Undo UI | Edit.2 |
| E1–E5 | Edit.1–2 冒烟 |
| Docs | Edit.3 |

## Placeholder scan

无 TBD；`PROTO_TREE_INVALID=422` 已锁。
