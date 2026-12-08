# Proto DSL D2：可视化组件模型（Phase 2）

- **状态**：Accepted（2026-12-08）
- **前置**：[`2026-12-07-proto-dsl-d2-components-design.md`](./2026-12-07-proto-dsl-d2-components-design.md)（Phase 1 Accepted）
- **实现计划**：[`../plans/2026-12-08-proto-dsl-d2-phase2.md`](../plans/2026-12-08-proto-dsl-d2-phase2.md)
- **日期**：2026-12-08
- **背景**：Phase 1 已覆盖 NavBar / Button / Card / List / Modal 等主路径观感；示例 DSL 中的 **Grid / KeyValueItem / AgreementRow / CheckboxRow** 以及 **Badge / AlertBox 强化** 仍缺失，生成稿在「元信息区 / 协议清单 / 底栏确认 / 风险提示」上仍偏弱。

---

## 0. 已拍板

| 议题 | 决定 |
|------|------|
| 方向 | 沿用 Phase 1 三层同步：**Prompt + validate/sanitize + 画布渲染** |
| 范围 | Phase 1 分期表 Phase 2 全量：`Grid`、`KeyValueItem`、`AgreementRow`、`CheckboxRow`、`Badge` 强化、`AlertBox` 强化 |
| 不做 | `Skeleton` / `StateBanner` / `stateVariants` / action 运行时（Phase 3） |
| 实现路径 | **方案 A**：扩展现有 whitelist / `ui-node-view` / prompts / stub，不新建独立 form 包 |

---

## 1. 目标与非目标

### 1.1 目标

1. 生成稿可呈现：**双列元信息 Grid、协议行 AgreementRow、底栏 CheckboxRow、风险 AlertBox**，且 Badge 多 tone 可辨。
2. type / props / layout 与 [`Proto-DSL示例.json`](../../../Proto-DSL示例.json) **同构可读**；非法 key 丢弃。
3. 节点可点选；文案 / 状态 / checked 走既有 `/proto/patch`；「加一行协议」等结构变更走 `/proto/tree-patch`。
4. Prompt、后端校验、前端 normalize/渲染三层同步；出站仍经 `AiGatewayAdapter`。

### 1.2 非目标

- Phase 3：`Skeleton`、`StateBanner`、`stateVariants`（empty/error/loading）、`openDoc:` / checkbox 点击运行时。
- 像素级设计系统还原。
- 改写 Decision / attach-need / 文档链路。
- 为 Phase 2 单独引入新包或新 Agent。

---

## 2. 组件白名单（增量）

### 2.1 新增 type

| type | 角色 | 必备 / 常用 props | 说明 |
|------|------|-------------------|------|
| `Grid` | 容器 | — | `layout.columns` ∈ {2,3,4}，默认 2；子节点多为 `KeyValueItem` |
| `KeyValueItem` | 叶子 | `label`, `value`, `highlight?` | `highlight`: `default` \| `success` \| `warning` \| `danger` |
| `AgreementRow` | 叶子 | `title`, `tag?`, `statusText?`, `statusTone?`, `action?` | 左标题+tag，右状态文案；`action` 只存不执行 |
| `CheckboxRow` | 叶子 | `checked`, `text` | 静态勾选 UI；改勾选靠 AI patch，不靠点击切换 |

### 2.2 既有 type 强化

| type | 增量 |
|------|------|
| `Badge` | `tone` 扩展：`default` \| `warning` \| `success` \| `primary` \| `danger`（Phase 1 仅 default/warning） |
| `AlertBox` | 增加 `icon?`、`tone?`（`default` \| `warning` \| `danger` \| `info`）；保留 `title?`、`text` |

### 2.3 分类归属（校验）

- **容器**：`Grid` 加入 `UI_CONTAINER_TYPES`（可有 children）。
- **叶子**：`KeyValueItem`、`AgreementRow`、`CheckboxRow` 加入 `UI_LEAF_TYPES`。
- `AlertBox` 保持 Phase 1 归属（可点选、以 props 为主）；本波不改为必须带子节点的容器。

### 2.4 节点形状

沿用 Phase 1：

```ts
type UiNode = {
  id: string
  type: string
  children?: UiNode[]
  layout?: FrameLayout
  style?: Record<string, string>
  props?: Record<string, string | number | boolean>
  bindElementId?: string
}
```

---

## 3. layout / props / style 白名单增量

### 3.1 layout

| 增量 key | 规则 |
|----------|------|
| `columns` | 仅 `Grid` 有意义；数值 2\|3\|4（非法则默认 2） |
| `marginTop` | 字符串或数字，sanitize 后写入 layout（与示例同构） |

**枚举映射**（打开示例 / 模型偶发 CSS 别名时）：

| 入参 | 归一 |
|------|------|
| `space-between` | `between` |
| `flex-start` | `start` |
| `flex-end` | `end` |

### 3.2 props

在现有 `_ALLOWED_PROP_KEYS` 上确保包含：

- 已有：`label`, `value`, `checked`, `icon`, `tone`, `tag`, `title`, `text`, `action`
- 新增：`highlight`, `statusText`, `statusTone`

按 type 过滤时：

| type | 允许 props |
|------|------------|
| `Grid` | （无业务 props；忽略多余） |
| `KeyValueItem` | `label`, `value`, `highlight` |
| `AgreementRow` | `title`, `tag`, `statusText`, `statusTone`, `action` |
| `CheckboxRow` | `checked`, `text` |
| `Badge` | `text`, `tone` |
| `AlertBox` | `title`, `text`, `icon`, `tone` |

### 3.3 style

沿用 Phase 1 style 白名单；不为本波单独扩 `boxShadow` / 任意 `border`（示例里写在 style 的复杂边框可降级为背景+圆角观感）。

---

## 4. 画布渲染约定

| 组件 | 观感要点 |
|------|----------|
| `Grid` | CSS `grid`；`grid-template-columns: repeat(columns, minmax(0,1fr))`；gap/padding/margin 来自 layout；子节点逐格渲染 |
| `KeyValueItem` | 上 label（caption 灰字）下 value；`highlight` 只影响 value 颜色 |
| `AgreementRow` | 灰底圆角行；左：标题 + 小 tag；右：`statusText` 按 `statusTone` 着色；可点选 |
| `CheckboxRow` | 左侧 □ / ☑（由 `checked`），右侧多行 `text`；可点选整行 |
| `Badge` | 五 tone 色板：灰 / 琥珀 / 绿 / 蓝 / 红 |
| `AlertBox` | 按 `tone` 换底色边框；可选左侧 icon glyph（复用 IconButton 字形映射；未知 icon 用默认 tip） |

旧稿无这些 type 时行为不变。打开含 Phase 3 type 的示例时：`Skeleton` / `StateBanner` / `stateVariants` **本波不渲染**（忽略或走未知节点降级，不报错阻断整页）。

---

## 5. 生成、改稿与 stub

### 5.1 Prompt

- `proto_generate.yaml`：白名单加入新 type；引导场景：
  - 产品/投资者元信息 → `Grid` + `KeyValueItem`
  - 协议清单 → `AgreementRow`（可包在 `Card`/`Container`）
  - 底栏确认 → `StickyFooter` 内 `CheckboxRow` + `Button`
  - 合规提示 → `AlertBox`
- `proto_tree_patch.yaml`：允许插入/删除/重排上述节点；「加一条协议」→ 新增 `AgreementRow`
- `proto_patch.yaml`：允许改 `KeyValueItem` value/highlight、`AgreementRow` status*、`CheckboxRow` checked、`Badge`/`AlertBox` text/tone

### 5.2 校验与 normalize

- 后端 `proto_validate`：扩展 type / props / layout 白名单与映射。
- 前端 `api-doc` / `types`：同步 union 与 normalize；可点选叶子含新三叶子 + 强化后的 Badge/AlertBox。

### 5.3 Structure intent（轻量）

- 「加协议 / 加一行协议」→ tree-patch，目标类型 `AgreementRow`。
- 「勾选 / 取消勾选 / 改状态」且焦点为 `CheckboxRow` / `AgreementRow` → style/props patch（非 tree 结构）。
- 不引入新的独立 intent 引擎；复用现有 `structure-intent` 关键词扩展即可。

### 5.4 Stub

升级 stub fixture：在既有 PageShell 页内增加至少：

- 1 个 `Grid`（2 个 `KeyValueItem`）
- 1 个 `AgreementRow` 或 `CheckboxRow`
- 1 个多 tone `Badge` 或带 `icon` 的 `AlertBox`

保证 `AI_GATEWAY_STUB=1` 时肉眼可见 Phase 2 组件。

---

## 6. 验收

1. 重新生成（或 stub）H5 稿：可见 **Grid 元信息 + AgreementRow/CheckboxRow + AlertBox/Badge tone**。
2. 上述新叶子可点选；AI 可改文案 / `statusText` / `checked`。
3. 「加一条协议」类指令走 tree-patch，树上出现新 `AgreementRow`。
4. Phase 1 回归：旧 type 稿可打开；pytest + 前端 typecheck 通过。
5. 含 Phase 3 节点的示例 JSON 打开不炸（忽略未支持 type）。

---

## 7. 实现切片（计划阶段再拆任务）

建议微任务顺序（每项人工门禁）：

1. 后端 type/props/layout 校验 + Prompt + stub
2. 前端 types + normalize + 可点选绑定
3. `ui-node-view` 渲染（Grid / KV / Agreement / Checkbox / Badge·Alert 强化）
4. structure-intent 轻量扩展 + 测试

---

## 8. 确认

已确认。实现按 [`../plans/2026-12-08-proto-dsl-d2-phase2.md`](../plans/2026-12-08-proto-dsl-d2-phase2.md) 微任务推进，每 Task Human Pass。
