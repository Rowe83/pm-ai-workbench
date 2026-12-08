# Proto DSL D2 Phase 3 (State Variants + Preview Actions) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans. Checkbox steps. **Human Pass 每个 Task 后停。**

**Goal:** 让原型树支持 Skeleton/StateBanner 与 `stateVariants`/`stateOverrides`（跟页级 uiState），并在 Preview 下执行最小 action（openModal / Checkbox toggle / openDoc·retry toast）。

**Architecture:** 沿用 D2 三层同步——后端 whitelist + sanitize（含 variants 递归）+ Prompt/stub；前端 types/normalize；画布 `ui-node-phase3` 渲染 + 页 `uiState` 解析子树；Preview 会话态 `PreviewLocal`（不写回文档），既有 `interactions[]` 不变。

**Tech Stack:** FastAPI · pytest · Next.js · Tailwind · Vitest

**Spec:** [`../specs/2026-12-08-proto-dsl-d2-phase3-design.md`](../specs/2026-12-08-proto-dsl-d2-phase3-design.md)

## Global Constraints

- 新增 type 仅：`Skeleton` | `StateBanner`
- 字段：`stateVariants` / `stateOverrides`（UiState keys：`default|empty|error|loading`）
- Action：**仅 Preview** — `openModal:<id>` 开同页 Modal；Checkbox 本地 toggle；`openDoc:*`/`retry:*`/未知 → toast；不写回文档
- Edit：选中 + AI；不跑 action；工具条切 uiState 仍切换 variants（Edit/Preview 均跟工具条）
- 禁止：真文档、真重试、持久化 PreviewLocal、新 ProtoAction kind
- 单文件 ≤500：Phase 3 渲染进 `ui-node-phase3.tsx`；纯函数解析可放 `web/src/lib/proto/state-variants.ts`
- 无 `any`；Prompt 仅 `services/ai_engine/prompts/`；AI 出站经 `AiGatewayAdapter`
- Human Pass 每 Task

## File map

| Path | Responsibility |
|------|----------------|
| `api/app/agents/proto_validate.py` | Skeleton/StateBanner + sanitize variants/overrides |
| `api/app/agents/proto_fixture.py` | stub 四态 + openModal:guide + Checkbox |
| `api/app/agents/proto_bindings.py` | SELECTABLE 含 StateBanner（Skeleton 可选绑定） |
| `services/ai_engine/prompts/proto_generate.yaml` | variants + openModal 约定 |
| `services/ai_engine/prompts/proto_patch.yaml` | StateBanner/Skeleton 字段 |
| `api/tests/test_proto_d2_phase3.py` | validate/stub 回归 |
| `web/src/lib/proto/types.ts` | types + FrameNode 字段 |
| `web/src/lib/proto/api-doc.ts` | normalize variants/overrides |
| `web/src/lib/proto/state-variants.ts` | `resolveNodeForUiState(node, uiState)` |
| `web/src/lib/proto/preview-actions.ts` | 解析 `props.action` → patch PreviewLocal / toast |
| `web/src/components/proto-canvas/ui-node-phase3.tsx` | Skeleton / StateBanner 渲染 |
| `web/src/components/proto-canvas/ui-node-view.tsx` | 注册 type；吃 resolved children/props；Modal open 覆盖 |
| `web/src/components/proto-canvas/phone-stage.tsx` / `frame-tree-stage.tsx` / `canvas-workspace.tsx` | 下传 `uiState` + PreviewLocal；Reset 清空 |
| Vitest | state-variants / preview-actions / phase3 组件 |

## Locked constants

- Toast：`文档预览（原型）` / `已触发重试（原型）` / `动作已记录（原型）` / `无法打开弹层`
- Skeleton 默认：`height=52px` `radius=8px`；背景 `#E8EAED`；`animate-pulse`
- StateBanner：居中卡片感；title 15px semibold；description caption
- Modal 匹配：`node.id === id` 或 `props.modalId === id`

---

### Task D2P3.1: 后端 type / variants 校验 + Prompt + stub

**Files:** `proto_validate.py`, `proto_fixture.py`, `proto_bindings.py`, prompts, `test_proto_d2_phase3.py`

**Interfaces:**
- Produces: `Skeleton|StateBanner` in `UI_LEAF_TYPES`；`_sanitize_node` 保留 `stateVariants`/`stateOverrides`
- Produces: stub page with variants + `openModal:guide` + Modal id `guide`

- [ ] **Step 1: Write failing tests** in `api/tests/test_proto_d2_phase3.py`

```python
def test_sanitize_keeps_state_variants_and_skeleton() -> None:
    tree = {
        "id": "root",
        "type": "PageShell",
        "children": [
            {
                "id": "nav",
                "type": "NavBar",
                "layout": {"direction": "row", "justify": "between", "align": "center"},
                "children": [],
            },
            {
                "id": "box",
                "type": "Container",
                "stateVariants": {
                    "loading": {
                        "children": [
                            {
                                "id": "sk1",
                                "type": "Skeleton",
                                "props": {"height": "52px", "radius": "8px", "evil": 1},
                            }
                        ]
                    },
                    "bogus": {"children": []},
                },
                "children": [
                    {
                        "id": "sb",
                        "type": "StateBanner",
                        "props": {
                            "title": "空",
                            "description": "无数据",
                            "retryAction": "retry:load",
                        },
                    }
                ],
            },
        ],
    }
    # validate_generated_document(...)
    # assert "bogus" not in stateVariants
    # assert Skeleton props without evil; StateBanner kept
```

- [ ] **Step 2: Run RED** — `cd api && .venv/bin/python -m pytest tests/test_proto_d2_phase3.py -v`
- [ ] **Step 3: Implement sanitize** — per-type props；递归 variants children；overrides 仅 props 白名单；加 `retryAction`/`radius`/`height`/`width` 到 prop keys as needed
- [ ] **Step 4: Prompt + stub** — generate 引导 variants；stub 含四态 Container + guide Modal + CheckboxRow
- [ ] **Step 5: GREEN + commit** `feat(proto): add D2 Phase 3 types variants sanitize and stub`
- [ ] **Human Pass:** 读 Prompt；stub JSON 含 Skeleton/StateBanner/stateVariants

---

### Task D2P3.2: 前端 types + normalize + resolveNodeForUiState

**Files:** `types.ts`, `api-doc.ts`, `state-variants.ts`, tests

**Interfaces:**
- Produces: `resolveNodeForUiState(node, uiState): { props, children }`
- Produces: normalize 保留 variants/overrides；SELECTABLE 含 StateBanner（Skeleton 可不进 SELECTABLE，或进 — 与 bindings 一致，推荐 StateBanner 可选、Skeleton 不强制）

- [ ] **Step 1: Failing tests**

```ts
// state-variants.test.ts
it("uses variant children for loading", () => {
  const resolved = resolveNodeForUiState(nodeWithVariants, "loading")
  expect(resolved.children?.[0]?.type).toBe("Skeleton")
})
it("merges stateOverrides into props", () => {
  const resolved = resolveNodeForUiState(textWithOverrides, "empty")
  expect(resolved.props.text).toBe("暂无待签协议")
})
```

- [ ] **Step 2: RED** — vitest
- [ ] **Step 3: Implement** types + normalize + resolve helper
- [ ] **Step 4: GREEN + commit** `feat(proto): normalize stateVariants and resolve uiState trees`
- [ ] **Human Pass:** tsc + vitest 绿；示例片段 normalize 不丢 variants

---

### Task D2P3.3: 画布渲染 Skeleton / StateBanner + variants 接线

**Files:** `ui-node-phase3.tsx`, `ui-node-view.tsx`, `frame-tree-stage.tsx` / `phone-stage.tsx`（下传 `uiState`）

**Interfaces:**
- Consumes: `uiState` from canvas；`resolveNodeForUiState` before render children
- Produces: visible Skeleton pulse；StateBanner；切工具条内容变

- [ ] **Step 1: Failing component tests** — Skeleton 文本/role；StateBanner title；resolved loading children
- [ ] **Step 2: Implement phase3 render + wire uiState into tree render path**
- [ ] **Step 3: GREEN + commit** `feat(proto): render Skeleton StateBanner and stateVariants`
- [ ] **Human Pass:** stub/示例切 loading/empty/error/default 肉眼正确

---

### Task D2P3.4: Preview actions + PreviewLocal + Reset

**Files:** `preview-actions.ts`, canvas workspace / phone-stage / ui-node-view (Checkbox/Modal/action click), tests

**Interfaces:**
```ts
type PreviewLocal = {
  openModalId: string | null
  checkedByElementId: Record<string, boolean>
}
export const applyPropAction = (
  action: string,
  ctx: { pageTree: FrameNode; previewLocal: PreviewLocal }
): { previewLocal: PreviewLocal; toast?: string }
```

- [ ] **Step 1: Unit tests** — openModal 命中/未命中；openDoc/retry toast；checkbox toggle helper
- [ ] **Step 2: Wire Preview only** — onActivate：若 preview 且有 action → apply；Checkbox → toggle map；Modal `open` 有效值含 `openModalId`
- [ ] **Step 3: Reset clears PreviewLocal**
- [ ] **Step 4: GREEN + commit** `feat(proto): preview openModal checkbox and action toasts`
- [ ] **Human Pass smoke:**
  1. 四态切换  
  2. Preview openModal  
  3. Preview Checkbox + Reset  
  4. openDoc/retry toast  
  5. Phase 1–2 旧稿  

---

## Spec coverage

| Spec § | Task |
|--------|------|
| 2.1 Skeleton/StateBanner | D2P3.1 + D2P3.3 |
| 2.2–2.3 variants/overrides | D2P3.1 + D2P3.2 + D2P3.3 |
| 3 Preview actions | D2P3.4 |
| 4 Prompt/stub | D2P3.1 |
| 5 验收 | D2P3.4 Human Pass |

## Execution order

`D2P3.1 → D2P3.2 → D2P3.3 → D2P3.4`
