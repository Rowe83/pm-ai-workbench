# Proto DSL D2 Components (Phase 2) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans. Checkbox steps. **Human Pass 每个 Task 后停。**

**Goal:** 让生成原型呈现 Grid 元信息、AgreementRow 协议行、CheckboxRow 底栏确认，并强化 Badge / AlertBox tone，与示例 DSL 同构。

**Architecture:** 沿用 Phase 1 三层同步——后端 whitelist/sanitize + Prompt/stub，前端 types/normalize/可点选，画布按 type 渲染；结构类「加协议」走 tree-patch，文案/状态/勾选走 props patch。`AgreementRow.statusText` 与 `ListItem.tag` 分字段，不再把 `statusText` 全局别名成 `tag`。

**Tech Stack:** FastAPI · pytest · Next.js · Tailwind · Vitest

**Spec:** [`../specs/2026-12-08-proto-dsl-d2-phase2-design.md`](../specs/2026-12-08-proto-dsl-d2-phase2-design.md)

## Global Constraints

- 新增 type 仅：`Grid` | `KeyValueItem` | `AgreementRow` | `CheckboxRow`；强化既有 `Badge` / `AlertBox`
- **禁止**本波实现：`Skeleton` | `StateBanner` | `stateVariants` | action 运行时（checkbox 点击切换、`openDoc:`）
- `AgreementRow`：`tag` = 左侧小标；`statusText`/`statusTone` = 右侧状态（与 ListItem 右侧用 `tag` 不同）
- NL patch：保留 `status`→`tag`（ListItem）；**取消** `statusText`→`tag` 全局别名；白名单新增 `statusText`/`statusTone`/`highlight`/`checked`/`label`/`value`
- layout 增量：`columns`（2|3|4）、`marginTop`；justify/align 映射 `space-between`→`between`、`flex-start`→`start`、`flex-end`→`end`
- 单文件 ≤500 行目标：`ui-node-view.tsx` 已超限 → Phase 2 渲染进新文件，不继续堆 case
- 无 `any`；Prompt 仅 `services/ai_engine/prompts/`；AI 出站经 `AiGatewayAdapter`
- Human Pass 每 Task

## File map

| Path | Responsibility |
|------|----------------|
| `api/app/agents/proto_validate.py` | type/layout/props 白名单 + 枚举映射 + 可选 per-type props |
| `api/app/agents/proto_fixture.py` | stub 增加 Grid/KV/Agreement 或 Checkbox/Badge·Alert |
| `api/app/agents/proto_bindings.py` | SELECTABLE + sync `statusText`/`checked`/`label`/`value`/`highlight`/`statusTone` |
| `api/app/services/proto_service.py` | `_PROP_KEYS` / `_PROP_ALIASES` 调整 |
| `services/ai_engine/prompts/proto_generate.yaml` | 场景引导 + 白名单 |
| `services/ai_engine/prompts/proto_tree_patch.yaml` | 新 type + 加协议行 |
| `services/ai_engine/prompts/proto_patch.yaml` | AgreementRow/CheckboxRow/KV 字段约定 |
| `api/tests/test_proto_d2_phase2.py` | 校验 / stub / bindings / filter 回归 |
| `web/src/lib/proto/types.ts` | FrameNodeType ∪ layout.columns/marginTop |
| `web/src/lib/proto/api-doc.ts` | FRAME_NODE_TYPES / NODE_PROP_KEYS / layout normalize / SELECTABLE |
| `web/src/lib/proto/structure-intent.ts` | 「协议」结构意图 |
| `web/src/components/proto-canvas/ui-node-phase2.tsx` | Grid/KV/Agreement/Checkbox + Badge/Alert 强化渲染 |
| `web/src/components/proto-canvas/ui-node-view.tsx` | 注册 D2_TYPES + 委托 phase2 |
| `web/src/lib/proto/api-doc-d2.test.ts` / `structure-intent.test.ts` / phase2 组件测 | 前端回归 |

## Locked constants

- Grid columns default: `2`；允许 `2|3|4`
- Badge tones: `default` 灰 / `warning` 琥珀 / `success` 绿 / `primary` 蓝 / `danger` 红
- AlertBox tones: `default`\|`warning`\|`danger`\|`info`（缺省 warning 观感可保留 Phase 1 琥珀）
- AgreementRow 行底：`#F7F8FA`，圆角 `8px`
- Checkbox 未选 `□` / 已选 `☑`（文本字形即可，不引新 icon 库）

---

### Task D2P2.1: 后端 type / layout / props 校验 + Prompt + stub + patch 字段

**Files:**
- Modify: `api/app/agents/proto_validate.py`
- Modify: `api/app/agents/proto_fixture.py`
- Modify: `api/app/agents/proto_bindings.py`
- Modify: `api/app/services/proto_service.py`
- Modify: `services/ai_engine/prompts/proto_generate.yaml`
- Modify: `services/ai_engine/prompts/proto_tree_patch.yaml`
- Modify: `services/ai_engine/prompts/proto_patch.yaml`
- Create: `api/tests/test_proto_d2_phase2.py`
- Modify: `api/tests/test_proto_nl_patch.py`（`statusText` 别名断言）

**Interfaces:**
- Produces: `Grid` ∈ `UI_CONTAINER_TYPES`；`KeyValueItem|AgreementRow|CheckboxRow` ∈ `UI_LEAF_TYPES`
- Produces: layout 接受 `columns`/`marginTop` + justify/align 别名映射
- Produces: `_ALLOWED_PROP_KEYS` 含 `highlight|statusText|statusTone`
- Produces: `_PROP_KEYS` 含同上 + `checked|label|value`；去掉 `statusText`→`tag`
- Produces: `SELECTABLE_D2_TYPES` 含三新叶子；`sync_bound_tree_props` 同步新字段
- Consumes: 既有 `validate_generated_document` / `build_stub_document` / `materialize_selectable_bindings`

- [ ] **Step 1: Write failing tests**

```python
# api/tests/test_proto_d2_phase2.py
from app.agents.proto_fixture import build_stub_document
from app.agents.proto_validate import validate_generated_document
from app.agents.proto_bindings import materialize_selectable_bindings, sync_bound_tree_props
from app.services.proto_service import _filter_props


def test_sanitize_phase2_types_and_layout_aliases() -> None:
    tree = {
        "id": "root",
        "type": "PageShell",
        "layout": {"direction": "column"},
        "children": [
            {
                "id": "nav",
                "type": "NavBar",
                "layout": {"direction": "row", "justify": "space-between", "align": "flex-start"},
                "children": [],
            },
            {
                "id": "grid",
                "type": "Grid",
                "layout": {"columns": 2, "gap": "8px", "marginTop": "2px", "padding": "10px"},
                "children": [
                    {
                        "id": "kv1",
                        "type": "KeyValueItem",
                        "props": {
                            "label": "投资者类型",
                            "value": "专业投资者",
                            "highlight": "success",
                            "evil": 1,
                        },
                    }
                ],
            },
            {
                "id": "agr",
                "type": "AgreementRow",
                "props": {
                    "title": "《风险揭示书》",
                    "tag": "必读",
                    "statusText": "已阅读",
                    "statusTone": "success",
                    "action": "openDoc:risk",
                },
            },
            {
                "id": "chk",
                "type": "CheckboxRow",
                "props": {"checked": False, "text": "我已阅读并同意"},
            },
        ],
    }
    doc = {
        "needId": "need-p2",
        "version": 1,
        "status": "explore",
        "fidelity": "L2",
        "layoutIntent": "h5",
        "viewport": {"w": 375, "h": 600},
        "pages": [{"id": "p0", "name": "签", "order": 0, "tree": tree}],
        "elements": [],
        "changes": [],
    }
    out = validate_generated_document(doc, need_id="need-p2", layout_intent="h5")
    nav = out["pages"][0]["tree"]["children"][0]
    assert nav["layout"]["justify"] == "between"
    assert nav["layout"]["align"] == "start"
    grid = out["pages"][0]["tree"]["children"][1]
    assert grid["layout"]["columns"] == 2
    assert grid["layout"]["marginTop"] == "2px"
    kv = grid["children"][0]
    assert kv["props"] == {
        "label": "投资者类型",
        "value": "专业投资者",
        "highlight": "success",
    }
    agr = out["pages"][0]["tree"]["children"][2]
    assert agr["props"]["statusText"] == "已阅读"
    assert agr["props"]["tag"] == "必读"


def test_filter_props_keeps_status_text_separate_from_tag() -> None:
    assert _filter_props({"statusText": "已阅读", "tag": "必读"}) == {
        "statusText": "已阅读",
        "tag": "必读",
    }
    assert _filter_props({"status": "未签署"}) == {"tag": "未签署"}


def test_stub_contains_phase2_nodes() -> None:
    doc = build_stub_document(need_id="n", layout_intent="h5")
    types: set[str] = set()

    def walk(n: dict) -> None:
        types.add(str(n.get("type")))
        for c in n.get("children") or []:
            if isinstance(c, dict):
                walk(c)

    for page in doc["pages"]:
        walk(page["tree"])
    assert "Grid" in types
    assert "KeyValueItem" in types
    assert "AgreementRow" in types or "CheckboxRow" in types


def test_materialize_and_sync_agreement_status() -> None:
    doc = {
        "needId": "need-p2",
        "version": 1,
        "status": "explore",
        "fidelity": "L2",
        "layoutIntent": "h5",
        "viewport": {"w": 375, "h": 600},
        "pages": [
            {
                "id": "p0",
                "name": "签",
                "order": 0,
                "tree": {
                    "id": "root",
                    "type": "PageShell",
                    "children": [
                        {
                            "id": "agr",
                            "type": "AgreementRow",
                            "props": {
                                "title": "合同",
                                "tag": "核心",
                                "statusText": "待阅读",
                                "statusTone": "primary",
                            },
                        }
                    ],
                },
            }
        ],
        "elements": [],
        "changes": [],
    }
    out = materialize_selectable_bindings(doc)
    el = next(e for e in out["elements"] if e["id"].endswith("agr") or "agr" in e["id"])
    sync_bound_tree_props(out, el["id"], {"statusText": "已阅读", "statusTone": "success"})
    node = out["pages"][0]["tree"]["children"][0]
    assert node["props"]["statusText"] == "已阅读"
    assert node["props"]["statusTone"] == "success"
    assert node["props"]["tag"] == "核心"
```

同时改 `api/tests/test_proto_nl_patch.py` 中：

```python
assert _filter_props({"statusText": "已签署"}) == {"statusText": "已签署"}
```

- [ ] **Step 2: Run tests — expect FAIL**

```bash
cd api && python -m pytest tests/test_proto_d2_phase2.py tests/test_proto_nl_patch.py::test_filter_props_accepts_list_item_tag_aliases -v
```

Expected: FAIL（未知 type / statusText 仍映射为 tag / stub 无 Grid）

- [ ] **Step 3: Implement validate**

在 `proto_validate.py`：

```python
UI_CONTAINER_TYPES = frozenset({..., "Grid"})
UI_LEAF_TYPES = frozenset({..., "KeyValueItem", "AgreementRow", "CheckboxRow"})

_ALLOWED_LAYOUT_KEYS = frozenset({
    "direction", "gap", "padding", "margin", "flex", "justify", "align",
    "columns", "marginTop",
})

_JUSTIFY_ALIASES = {"space-between": "between", "flex-start": "start", "flex-end": "end"}
_ALIGN_ALIASES = {"flex-start": "start", "flex-end": "end", "space-between": "between"}

_ALLOWED_PROP_KEYS = frozenset({
    # existing...
    "highlight", "statusText", "statusTone",
})

_PROPS_BY_TYPE: dict[str, frozenset[str]] = {
    "KeyValueItem": frozenset({"label", "value", "highlight"}),
    "AgreementRow": frozenset({"title", "tag", "statusText", "statusTone", "action"}),
    "CheckboxRow": frozenset({"checked", "text"}),
    "Badge": frozenset({"text", "tone"}),
    "AlertBox": frozenset({"title", "text", "icon", "tone"}),
    "Grid": frozenset(),
}
```

`_sanitize_layout`：对 `justify`/`align` 先做 alias 再校验；`columns` 仅保留 int/float ∈ {2,3,4}（否则若出现则写 2）；`marginTop` 同 padding 字符串化。

`_sanitize_props`：若 `node_type in _PROPS_BY_TYPE`，只保留该集合（空集合 = 丢弃全部 props）；否则沿用共享白名单。

- [ ] **Step 4: Implement bindings + filter + prompts + stub**

`proto_service.py`：

```python
_PROP_KEYS = frozenset({
    "text", "title", "description", "tag", "color", "background", "borderColor",
    "radius", "fontsize", "height", "disabled", "fontWeight",
    "statusText", "statusTone", "highlight", "checked", "label", "value",
})
_PROP_ALIASES = {
    # ... keep border/font aliases ...
    "status": "tag",
    # REMOVE statusText / status_text → tag
    "badge": "tag",
}
```

`proto_bindings.py`：`SELECTABLE_D2_TYPES` 加三叶子；`sync_bound_tree_props` 增加：

```python
for key in ("statusText", "statusTone", "highlight", "label", "value"):
    if key in props_patch:
        props[key] = props_patch[key]
if "checked" in props_patch:
    props["checked"] = bool(props_patch["checked"])
```

`_element_props_from_node`：AgreementRow 把 `statusText`/`tag`/`title` 写入 element.props；CheckboxRow 写 `text` + 可选把 checked 放 props（若 ElementProps 类型暂无 checked，至少 `text` 可改，checked 靠 sync 直写 tree——在 element.props 用现有字段不够时，扩展后端 element props dict 即可，前端 ElementProps 同步可选字段）。

Prompt 增量：

- `proto_generate.yaml`：容器加 `Grid`；叶子加 `KeyValueItem|AgreementRow|CheckboxRow`；props 白名单加 `highlight|statusText|statusTone`；layout 说明 `columns`/`marginTop` 与 alias；场景句：
  - 元信息 → Grid+KeyValueItem
  - 协议清单 → AgreementRow
  - 底栏确认 → StickyFooter 内 CheckboxRow+Button
  - 合规 → AlertBox（可带 icon/tone）
- `proto_tree_patch.yaml`：白名单同步；加「新增协议行：插入 AgreementRow」
- `proto_patch.yaml`：

```yaml
  AgreementRow：左侧小标 → tag；右侧阅读状态 → statusText（可配 statusTone）；勿把 statusText 写成 tag。
  CheckboxRow：勾选 → checked true/false；文案 → text。
  KeyValueItem：标签 → label；值 → value；强调 → highlight。
  ListItem 右侧状态仍用 tag；status 可映射为 tag。
```

Stub：在 `build_stub_document` 首页 Card 内插入 Grid（2× KeyValueItem），StickyFooter 内在 Button 前插入 CheckboxRow 或 Card 下插一条 AgreementRow；Badge tone=success 或 AlertBox 带 icon。

- [ ] **Step 5: Run tests — expect PASS**

```bash
cd api && python -m pytest tests/test_proto_d2_phase2.py tests/test_proto_nl_patch.py tests/test_proto_d2_components.py tests/test_proto_bindings.py -v
```

Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add api/app/agents/proto_validate.py api/app/agents/proto_fixture.py \
  api/app/agents/proto_bindings.py api/app/services/proto_service.py \
  services/ai_engine/prompts/proto_generate.yaml \
  services/ai_engine/prompts/proto_tree_patch.yaml \
  services/ai_engine/prompts/proto_patch.yaml \
  api/tests/test_proto_d2_phase2.py api/tests/test_proto_nl_patch.py
git commit -m "feat(proto): add D2 Phase 2 types sanitize prompts and stub"
```

- [ ] **Human Pass:** 读 Prompt；`AI_GATEWAY_STUB=1` 生成文档 JSON 含 Grid/Agreement 或 Checkbox；pytest 绿

---

### Task D2P2.2: 前端 types + normalize + selectable + structure-intent

**Files:**
- Modify: `web/src/lib/proto/types.ts`
- Modify: `web/src/lib/proto/api-doc.ts`
- Modify: `web/src/lib/proto/structure-intent.ts`
- Modify: `web/src/lib/proto/api-doc-d2.test.ts`
- Modify: `web/src/lib/proto/structure-intent.test.ts`
- Modify: `web/src/lib/proto/types.ts` 中 `ElementProps`（加可选 `statusText?` `statusTone?` `highlight?` `checked?` `label?` `value?`）

**Interfaces:**
- Consumes: 后端已输出的 Phase 2 节点形状
- Produces: `FrameNodeType` 含新四 type；`FrameLayout.columns?` / `marginTop?`；normalize 保留；SELECTABLE 含新叶子；`isStructureIntent("加一条协议") === true`

- [ ] **Step 1: Write failing tests**

```ts
// api-doc-d2.test.ts 追加
it("normalizes Grid columns and AgreementRow statusText", () => {
  const node = normalizeFrameNode({
    id: "g",
    type: "Grid",
    layout: { columns: 2, marginTop: "2px", justify: "space-between", align: "flex-start" },
    children: [
      {
        id: "a",
        type: "AgreementRow",
        props: { title: "合同", tag: "必读", statusText: "待阅读", statusTone: "primary" },
      },
    ],
  })
  expect(node?.layout?.columns).toBe(2)
  expect(node?.layout?.marginTop).toBe("2px")
  expect(node?.layout?.justify).toBe("between")
  expect(node?.layout?.align).toBe("start")
  expect(node?.children?.[0]?.props).toMatchObject({
    statusText: "待阅读",
    tag: "必读",
  })
})

it("materializes selectable bindings for KeyValueItem and CheckboxRow", () => {
  const doc = normalizeApiProtoDocument("need-1", "explore", 1, {
    layoutIntent: "h5",
    viewport: { w: 375, h: 600 },
    pages: [
      {
        id: "p0",
        name: "页",
        order: 0,
        tree: {
          id: "root",
          type: "PageShell",
          children: [
            { id: "kv", type: "KeyValueItem", props: { label: "类型", value: "机构" } },
            { id: "cb", type: "CheckboxRow", props: { checked: false, text: "同意" } },
          ],
        },
      },
    ],
    elements: [],
  })
  expect(doc.elements.some((e) => e.id.includes("kv"))).toBe(true)
  expect(doc.elements.some((e) => e.id.includes("cb"))).toBe(true)
})
```

```ts
// structure-intent.test.ts 追加
expect(isStructureIntent("加一条协议")).toBe(true)
expect(isStructureIntent("新增协议行")).toBe(true)
expect(isStructureIntent("把协议改成已阅读")).toBe(false)
```

- [ ] **Step 2: Run — expect FAIL**

```bash
cd web && npx vitest run src/lib/proto/api-doc-d2.test.ts src/lib/proto/structure-intent.test.ts
```

- [ ] **Step 3: Implement**

`types.ts`：

```ts
| "Grid"
| "KeyValueItem"
| "AgreementRow"
| "CheckboxRow"

export type FrameLayout = {
  // existing...
  columns?: 2 | 3 | 4 | number
  marginTop?: string
}
```

`api-doc.ts`：
- `FRAME_NODE_TYPES` 加四 type
- `NODE_PROP_KEYS` 加 `highlight`（`statusText`/`statusTone` 已有）
- `PROP_ALIASES`：删除 `statusText`/`status_text` → `tag`（保留 `status`→`tag`）
- `normalizeFrameLayout`：alias map + `columns` + `marginTop`
- `SELECTABLE_D2_TYPES` 加 `KeyValueItem|AgreementRow|CheckboxRow`
- `elementPropsFromD2Node`：同步 `statusText`/`tag`/`title`；`label`/`value` 可写入 text 或扩展 ElementProps
- 未知 type（Skeleton 等）：继续因不在 FRAME_NODE_TYPES 而丢弃子树——**不抛错**（现有行为满足验收 5）

`structure-intent.ts`：

```ts
if (ADD_RE.test(text) && /协议/.test(text)) return true
// TARGET_RE 可追加：协议
```

- [ ] **Step 4: Run — expect PASS**

```bash
cd web && npx vitest run src/lib/proto/api-doc-d2.test.ts src/lib/proto/structure-intent.test.ts
npx tsc --noEmit
```

- [ ] **Step 5: Commit**

```bash
git commit -m "feat(proto): normalize D2 Phase 2 types and selectable bindings"
```

- [ ] **Human Pass:** tsc / vitest 绿；打开含未知 type 的文档不炸

---

### Task D2P2.3: 画布渲染（独立 phase2 文件）

**Files:**
- Create: `web/src/components/proto-canvas/ui-node-phase2.tsx`
- Modify: `web/src/components/proto-canvas/ui-node-view.tsx`
- Create or modify: `web/src/components/proto-canvas/ui-node-phase2.test.tsx`（或现有 ui-node 测）

**Interfaces:**
- Consumes: `FrameNode` Phase 2 types + `renderChild` / selection handlers 与 `UiNodeView` 同契约
- Produces: `renderPhase2Node(props) => ReactNode | null`；null 表示非 phase2 type

- [ ] **Step 1: Write failing smoke test**

```tsx
import { render, screen } from "@testing-library/react"
import { renderPhase2Node } from "./ui-node-phase2"

it("renders Grid KeyValue Agreement Checkbox Badge tones", () => {
  const noop = () => {}
  const grid = renderPhase2Node({
    node: {
      id: "g",
      type: "Grid",
      layout: { columns: 2, gap: "8px" },
      children: [
        { id: "kv", type: "KeyValueItem", props: { label: "类型", value: "机构", highlight: "success" } },
      ],
    },
    byId: new Map(),
    selectedElementId: null,
    emphasizeError: false,
    canvasMode: "edit",
    onSelect: noop,
    renderChild: (n) =>
      renderPhase2Node({
        node: n,
        byId: new Map(),
        selectedElementId: null,
        emphasizeError: false,
        canvasMode: "edit",
        onSelect: noop,
        renderChild: () => null,
      }),
  })
  const { rerender } = render(<>{grid}</>)
  expect(screen.getByText("类型")).toBeTruthy()
  expect(screen.getByText("机构")).toBeTruthy()
})
```

（若项目 RTL 配置不同，改为轻量 node 快照 / class 断言；保持可跑。）

- [ ] **Step 2: Implement `ui-node-phase2.tsx`**

- `Grid`：`display:grid`；`gridTemplateColumns: repeat(columns,minmax(0,1fr))`；gap/padding/margin/marginTop 来自 layout；子节点 `renderChild`
- `KeyValueItem`：可点选 button；label caption；value 按 highlight 着色
- `AgreementRow`：灰底圆角；左 title+tag；右 statusText 按 statusTone
- `CheckboxRow`：□/☑ + text；可点选
- 导出 tone class map，供 Badge/Alert 复用：

```ts
export const BADGE_TONE_CLASS: Record<string, string> = {
  default: "bg-[#F5F7FA] text-muted-foreground",
  warning: "bg-[#FFF4E5] text-[#B45309]",
  success: "bg-[#E8F8EF] text-[#167C46]",
  primary: "bg-[#EEF2FF] text-[#3B5BDB]",
  danger: "bg-[#FEECEC] text-[#C92A2A]",
}
```

- [ ] **Step 3: Wire `ui-node-view.tsx`**

- `D2_TYPES` 加四 type
- 在 switch 最前：`const phase2 = renderPhase2Node(...); if (phase2) return phase2`
- **替换**现有 `Badge` / `AlertBox` case 为 phase2 实现（多 tone + Alert icon/tone），删除旧 case 避免分叉
- 文件行数：本 Task 后 `ui-node-view.tsx` 应下降或持平，新逻辑在 `ui-node-phase2.tsx`（≤500）

- [ ] **Step 4: Run**

```bash
cd web && npx vitest run src/components/proto-canvas/ui-node-phase2.test.tsx
npx tsc --noEmit
```

- [ ] **Step 5: Commit**

```bash
git commit -m "feat(proto): render D2 Phase 2 components on canvas"
```

- [ ] **Human Pass:** stub/重新生成可见 Grid、协议行或勾选行、Badge/Alert 多 tone；叶子可点选

---

### Task D2P2.4: structure-intent 回归 + 端到端冒烟清单

**Files:**
- Modify: `web/src/lib/proto/structure-intent.ts`（若 D2P2.2 未盖全）
- Modify: `web/src/lib/proto/structure-intent.test.ts`
- Optional: `services/ai_engine/prompts/proto_tree_patch.yaml` 补「协议」例句

**Interfaces:**
- Consumes: D2P2.1–3 已合并能力
- Produces: 「加一条协议」→ 前端 `isStructureIntent` true → dock 走 tree-patch（既有 `canvas-ai-dock` 路由，无需新 API）

- [ ] **Step 1: 补测**

```ts
expect(isStructureIntent("在协议清单加一条《补充协议》")).toBe(true)
expect(isListStructureIntent("加一条", true)).toBe(true)
```

- [ ] **Step 2: 手工冒烟清单（写入 PR/人工笔记即可）**

1. Stub 生成：见 Grid + Agreement/Checkbox
2. 选中 AgreementRow →「改成已阅读」→ patch 改 `statusText`，左侧 `tag` 不变
3. 选中 CheckboxRow →「勾选」→ `checked:true`
4. 「加一条协议」→ tree-patch，多一行 AgreementRow
5. 旧 Phase 1 稿仍可打开

- [ ] **Step 3: 全量相关测试**

```bash
cd api && python -m pytest tests/test_proto_d2_phase2.py tests/test_proto_d2_components.py tests/test_proto_nl_patch.py tests/test_proto_bindings.py -v
cd web && npx vitest run src/lib/proto src/components/proto-canvas/ui-node-phase2.test.tsx && npx tsc --noEmit
```

- [ ] **Step 4: Commit**（若有代码 diff）

```bash
git commit -m "test(proto): cover Phase 2 agreement structure intents"
```

- [ ] **Human Pass:** 冒烟 1–5 通过 → Phase 2 Done

---

## Spec coverage

| Spec § | Task |
|--------|------|
| 2 白名单新 type / Badge·Alert 强化 | D2P2.1 + D2P2.3 |
| 3 layout/props 增量与 alias | D2P2.1 + D2P2.2 |
| 4 画布渲染 | D2P2.3 |
| 5.1 Prompt | D2P2.1 |
| 5.2 normalize / selectable | D2P2.2 |
| 5.3 structure-intent | D2P2.2 + D2P2.4 |
| 5.4 stub | D2P2.1 |
| 6 验收 | D2P2.4 冒烟 |
| 非目标 Phase 3 | Global Constraints（不实现） |

## Execution order

`D2P2.1 → D2P2.2 → D2P2.3 → D2P2.4`
