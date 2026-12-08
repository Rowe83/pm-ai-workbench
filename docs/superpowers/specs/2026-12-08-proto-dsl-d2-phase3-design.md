# Proto DSL D2：状态变体与预览交互（Phase 3）

- **状态**：Accepted（2026-12-08）
- **前置**：
  - [`2026-12-07-proto-dsl-d2-components-design.md`](./2026-12-07-proto-dsl-d2-components-design.md)（Phase 1）
  - [`2026-12-08-proto-dsl-d2-phase2-design.md`](./2026-12-08-proto-dsl-d2-phase2-design.md)（Phase 2）
- **实现计划**：[`../plans/2026-12-08-proto-dsl-d2-phase3.md`](../plans/2026-12-08-proto-dsl-d2-phase3.md)
- **日期**：2026-12-08
- **背景**：Phase 1–2 已覆盖主路径可视化组件；示例 DSL 中的 **Skeleton / StateBanner / stateVariants / stateOverrides** 与字符串 **action**（`openModal:` 等）仍未生效。画布已有页级 `uiState` 工具条与 `interactions[]`（navigate / setUiState / showToast），本波把二者与 D2 树对齐为「可切四态 + Preview 最小交互」。

---

## 0. 已拍板

| 议题 | 决定 |
|------|------|
| 范围 | Skeleton + StateBanner + `stateVariants` / `stateOverrides` + Preview 最小 action |
| Action 深度 | **预览态最小可用**：`openModal:<id>`；Checkbox 点击切换；`openDoc:` / `retry:` → toast |
| 实现路径 | **方案 A**：扩展既有 whitelist / normalize / 画布渲染 / stub；继续拆 `ui-node-phase3` 文件 |
| Edit vs Preview | Preview 执行 action / 本地 toggle；Edit 仅选中与 AI 改稿（不跑 action） |
| 四态驱动 | 沿用页级 `uiState` 工具条；有 `stateVariants` 的节点跟当前 `uiState`（Edit 与 Preview 均跟工具条，便于 PM 看四态） |

---

## 1. 目标与非目标

### 1.1 目标

1. 打开含协议清单变体的示例稿：工具条切 **loading → Skeleton**，**empty/error → StateBanner**，**default → AgreementRow 列表**。
2. Preview：点击带 `openModal:<modalId>` 的控件，打开同页对应 **Modal**（忽略静态 `props.open`）。
3. Preview：点击 **CheckboxRow** 本地切换 `checked`；画布 **Reset** 清除本地预览覆盖。
4. `openDoc:*` / `retry:*` / 未知 action → toast（不接真文档/真请求）。
5. Prompt + validate + 渲染三层同步；出站仍经 `AiGatewayAdapter`。

### 1.2 非目标

- 真打开外部文档、真网络重试、侧开文档抽屉。
- 将 Preview 本地 `checked` / `openModalId` 写回 ProtoDocument。
- 新增 `ProtoAction` kind 入库（字符串 action 仍在 `props.action`）。
- 像素级设计系统；改 Decision / 文档链路。

---

## 2. 组件与字段

### 2.1 新增 type

| type | 角色 | props | 说明 |
|------|------|-------|------|
| `Skeleton` | 叶子 | `height?` `width?` `radius?` | 灰块占位；可轻微 pulse |
| `StateBanner` | 叶子 | `icon?` `title` `description?` `retryAction?` | 空/错说明；Preview 点整卡若有 `retryAction` → toast |

- `Skeleton` ∈ `UI_LEAF_TYPES`；`StateBanner` ∈ `UI_LEAF_TYPES`（可点选以便 AI 改文案）。
- 渲染进 `ui-node-phase3.tsx`（或等价拆分），避免继续堆高 `ui-node-view.tsx`。

### 2.2 节点增量形状

```ts
type UiState = "default" | "empty" | "error" | "loading"

type FrameNode = {
  id: string
  type: string
  children?: FrameNode[]
  layout?: FrameLayout
  style?: Record<string, string>
  props?: Record<string, string | number | boolean>
  bindElementId?: string
  /** 按页 uiState 替换子树 */
  stateVariants?: Partial<Record<UiState, { children: FrameNode[] }>>
  /** 按页 uiState 浅合并进本节点 props */
  stateOverrides?: Partial<Record<UiState, Record<string, string | number | boolean>>>
}
```

对齐 [`Proto-DSL示例.json`](../../../Proto-DSL示例.json)：`agreement_items_container.stateVariants`、`agreement_progress.stateOverrides`。

### 2.3 解析规则

1. 有效子树：若 `stateVariants[uiState]?.children` 存在（含空数组），用之；否则用 `node.children`。
2. 有效 props：`{ ...node.props, ...stateOverrides[uiState] }`（overrides 优先）。
3. 无 `stateVariants` / `stateOverrides`：与 Phase 2 相同。
4. 未知 UiState key：丢弃；variants 内 children 递归走既有 sanitize/normalize。
5. 打开示例时不再因未知 type 丢整段协议列表（本波登记 Skeleton/StateBanner 后保留）。

---

## 3. Action 运行时（Preview only）

### 3.1 触发源

| 源 | 条件 |
|----|------|
| `props.action` 字符串 | Button / TextLink / AgreementRow / StateBanner.retryAction 等 |
| `interactions[]` | 既有 `runClickActions`（不变） |
| CheckboxRow | 无 action 时 Preview 点击 → 本地 toggle |

### 3.2 字符串 action 白名单行为

| action | Preview 行为 |
|--------|----------------|
| `openModal:<id>` | 解析 id；在当前页树 DFS 找 `type===Modal` 且 `node.id===id`（或 `props.modalId===id` 若有）；设置会话态 `openModalId`；该 Modal 强制展示 |
| `openDoc:*` | toast：`文档预览（原型）` |
| `retry:*` | toast：`已触发重试（原型）` |
| 其他非空 | toast：`动作已记录（原型）` |

找不到 Modal：toast「无法打开弹层」。

### 3.3 本地 Preview 覆盖（不入文档）

```ts
type PreviewLocal = {
  openModalId: string | null
  checkedByElementId: Record<string, boolean>
}
```

- Checkbox 展示：`checkedByElementId[bindId] ?? props.checked`
- Modal 展示：`openModalId === node.id` **或**（无覆盖时）原 `props.open === true`
- 画布 **Reset**（既有预览重置）：清空 `PreviewLocal`，并重置页索引 / uiState / toast 既有逻辑

### 3.4 Edit 模式

- 点击：选中（既有）
- 不执行 `props.action`；不写 `checkedByElementId`
- 工具条切换 `uiState` 仍切换 `stateVariants` 展示（PM 可在编辑态看四态）

---

## 4. 校验 / Prompt / stub

### 4.1 validate & normalize

- `ALL_TYPES` / `FRAME_NODE_TYPES` / `D2_TYPES` 加入 `Skeleton` | `StateBanner`
- props：`height` `width` `radius`（Skeleton；可与 style 并存，props 优先高度）`description` `retryAction`（StateBanner；`retryAction` 可映射存 props）
- 递归 sanitize `stateVariants.*.children`；`stateOverrides` 仅允许 props 白名单 key
- 前端 `normalizeFrameNode` 同步保留上述字段

### 4.2 Prompt

- `proto_generate.yaml`：可对列表容器输出 `stateVariants`（default / loading / empty / error）；loading 用 Skeleton；empty/error 用 StateBanner；说明链 `action: openModal:<modalId>` 且 Modal `id` 稳定
- `proto_tree_patch.yaml` / `proto_patch.yaml`：允许改 StateBanner 文案、Skeleton 尺寸；结构补 variants 可选（非必须本波大改）

### 4.3 Stub

升级 stub 至少一页：

- Container（或 List 区）带 `stateVariants` 四态
- 一枚 `openModal:guide` 的 TextLink/Button + 同页 Modal `id=guide`
- StickyFooter 内 CheckboxRow（便于 Preview 点选）

---

## 5. 验收

1. 工具条切四态：带 variants 的区域内容正确切换（Skeleton / StateBanner / 默认列表）。
2. Preview：`openModal:` 打开对应 Modal；关闭/Reset 后恢复。
3. Preview：Checkbox 可切换；Reset 恢复文档值。
4. `openDoc` / `retry` 出 toast，不报错。
5. Phase 1–2 回归：pytest + 相关 vitest + tsc；旧稿无 variants 仍可开。

---

## 6. 实现切片（计划阶段再拆）

1. 后端 type/字段校验 + Prompt + stub  
2. 前端 types + normalize（stateVariants / overrides）  
3. 画布：Skeleton / StateBanner + variants 解析  
4. Preview action + PreviewLocal + 测试；Human Pass  

每 Task Human Pass。

---

## 7. 确认

已确认。实现按 [`../plans/2026-12-08-proto-dsl-d2-phase3.md`](../plans/2026-12-08-proto-dsl-d2-phase3.md) 微任务推进，每 Task Human Pass。
