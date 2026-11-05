# 原型画布详细设计

- **状态**：Draft（待人工确认）
- **日期**：2026-11-05
- **父规格**：[`2026-11-05-pm-ai-workbench-pipeline-design.md`](./2026-11-05-pm-ai-workbench-pipeline-design.md)
- **产品依据**：[`../../需求设计.md`](../../需求设计.md) §4.6；原型 `docs/prototype-workbuddy` 画布页（`#/design/:id`）
- **实现落点**：实现计划 Task D.1–D.2、E.5

---

## 1. 目标与原则

### 1.1 目标

在「改原型」阶段提供可视编辑与定稿能力，使 **Proto DSL 成为文档与交付包的源头**：元素可映射文档条款；未映射标缺口；探索稿不可打包。

### 1.2 原则（与原型约定一致）

1. **原型是源头**：文档是投影；改业务规则回结论 / 文档，不在属性面板改规则。
2. **探索稿 vs 定稿**：探索稿可改、不可打包、不进评审链接；定稿后才可生成文档。
3. **定稿在画布完成**：需求详情页无完整原型视图时，「下一步：定稿」送画布，不就地弹确认。
4. **主稿不被试稿污染**：分支试稿在平行副本上改，合并或丢弃显式操作。
5. **变更可追溯**：属性松手、AI 改元素、合并分支均写入 `Change[]`。
6. **空态给下一步**：无原型时引导回会话说「生成原型」。

### 1.3 渲染引擎选型（已拍板）

| 方案 | 说明 | 结论 |
|------|------|------|
| **A. Proto DSL + React 声明式渲染** | 页面/元素 JSON → 受信组件映射渲染手机框；AI 只改 DSL | **采用** |
| B. 嵌入 tldraw / Fabric 自由画布 | 强绘制，难与文档条款稳定映射 | P0 不用；手绘转正 P0.5 可局部引入 |
| C. 裸模型 HTML / GrapesJS | 不可控、难审计 | 禁止作主引擎 |

P0 舞台为 **固定画板渲染器**（对齐原型 375×812 mock）；不做无限画布排版。

---

## 2. 布局与信息架构

路由：`/design/[needId]`（可全宽，可无左侧主导航或折叠壳）。

```text
┌──────────────────────────────── canvas-top ────────────────────────────────┐
│ ← 返回会话 │ 需求名 · 当前页 │ 探索稿|定稿 │ [L1|L2|L3] │ ··· │ 定稿|出文档 │
├──────────────────────────── canvas-alert ──────────────────────────────────┤
│ 缺口摘要 · 查看 │ 生成依据 N 条 │ 探索稿不可打包 / 分支试稿提示              │
├──────────┬──────────────────────────────┬──────────────────────────────────┤
│ 左栏     │ 舞台 (canvas-stage)          │ 右栏 tabs                        │
│ 页面列表 │  stage-label                 │  来源 | 文档对照 | 属性           │
│ 元素清单 │  mock 375×812                │  rt-body                         │
│ 变更入口 │  四态切换按钮                │                                  │
│          │  [AI dock / FAB]             │                                  │
│          │  [手绘转正条 P0.5]           │                                  │
└──────────┴──────────────────────────────┴──────────────────────────────────┘
```

对照原型 DOM：`canvas-page` / `canvas-top` / `canvas-alert` / `canvas-main`（`canvas-left` · `canvas-stage` · `canvas-right`）。

---

## 3. 能力分期

| 能力 | P0 | P0.5+ |
|------|----|-------|
| 空态引导回会话 | ✓ | |
| 页面列表 + 元素清单 + orphan 红点 | ✓ | |
| 探索稿 / 定稿 + 顶栏提示 | ✓ | |
| 保真度 L1 / L2（视觉切换） | ✓ L1+L2 | L3 可交互热区 |
| 四态：默认 / 空 / 错 / 载 | ✓（按页有内容） | 态覆盖率统计 |
| AI 对话改选中元素 → patch + Change | ✓ | 多轮上下文增强 |
| 右侧：来源 / 文档对照 / 属性 | ✓ 基础 | 影响面块、设计系统深链 |
| 缺口列表 Sheet | ✓ | |
| 变更记录 Sheet | ✓ | |
| 重新生成（确认后） | ✓ | |
| 分支试稿（平行宇宙） | — | ✓ |
| 手绘草稿转正 | — | ✓ |
| 设计系统面板（色板/Token/同步蓝湖） | 只读摘要可 P0 | 完整 + 同步 |
| 可用性测试 Quant-UX | — | ✓ |
| 导出图片 / DSL 文件 | DSL JSON P0 | 切图等 |

---

## 4. Proto DSL（完整目标模型）

P0 实现可用子集；字段向前兼容，禁止破坏性改名。

### 4.1 根对象

```text
ProtoDocument
  need_id: UUID
  version: int                    # 每次 generate / 重大 regenerate +1
  status: explore | final
  fidelity_default: L1 | L2 | L3  # 用户切换为视图态，可存 last_fidelity
  viewport: { w: 375, h: 812 }    # P0 固定
  design_system_ref?: { id, name, ver }
  pages: Page[]
  elements: Element[]
  branches?: Branch[]             # P0.5
  meta: { generated_from_decision_version, created_at, updated_at }
```

### 4.2 Page

```text
Page
  id: string                      # e.g. page-login
  name: string                    # 登录页
  order: int
  states: PageStateKit            # 四态内容
```

```text
PageStateKit
  default: FrameTree              # 主树
  empty?: FrameTree | EmptyHint
  error?: FrameTree | ErrorOverlay
  loading?: FrameTree | LoadingHint
```

P0 简化：`Page` 可只存 `default` 树；空/错/载由渲染器按 `Element.state_overrides` 或页面级 template 合成（与原型 `mockBody` 行为一致即可）。

### 4.3 Element（文档映射单元）

元素是 **文档对照与缺口** 的原子，不一定 1:1 等于每个 DOM 节点；可对应可点击目标（`data-el`）。

```text
Element
  id: string                      # el-btn
  page_id: string
  name: string                    # 登录按钮
  role: title | input | button | tip | link | text | other
  doc_clause_id: string | null    # 如 "3.4"；null → orphan
  decide_ref?: int | string       # 关联结论条目
  note?: string                   # orphan 说明
  decide_status: ok | pending | conflict
  props: ElementProps             # 文案、色、圆角、禁用等
  node_ref?: string               # 指向 FrameTree 内节点 id
```

```text
ElementProps
  text?: string
  placeholder?: string
  color?: string
  background?: string
  radius?: number
  fontsize?: number
  height?: number
  disabled?: bool
  # 扩展：按 role 增字段，未知键忽略
```

**orphan 定义**：`doc_clause_id == null`（对齐原型 `e.doc` 假值）。红点展示于元素清单与舞台 target。

### 4.4 FrameTree（舞台结构，P0）

受信组件名白名单，禁止任意 HTML。

```text
FrameNode
  id: string
  type: status_bar | body | title | subtitle | field | input
        | button | tip | footer | spacer | stack | sketch_placeholder
  children?: FrameNode[]
  bind_element_id?: string        # 点击选中 → Element
  style_tokens?: { ... }          # 引用 design system token key
  visible_in_states?: (default|empty|error|loading)[]  # 默认全显
```

生成时由 ProtoAgent 输出 `pages[].tree` + `elements[]`；渲染器只认白名单 `type`。

### 4.5 Branch（P0.5）

```text
Branch
  id: string                      # branch-b
  name: string                    # 试色 / 试圆角
  base_version: int
  overlay: {                      # 相对主稿的 props 差分
    element_id → ElementProps patch
  }
  status: active | merged | discarded
```

视图：`onBranch=true` 时舞台合并 `main ⊕ overlay`；主稿持久化不变直至 merge。

### 4.6 Change

```text
Change
  id, need_id, proto_version?
  text: string                    # 主色由蓝改为青绿
  kind: 视觉 | 交互 | 功能 | 生成 | 合并 | 其它
  scope: string                   # 登录页 · 按钮
  source: ai | prop | branch_merge | sketch | system
  at, by
```

属性滑杆：**松手**记一条（对齐原型）；AI 发送成功记一条。

---

## 5. 视图状态（前端 Session，可不全持久化）

```text
CanvasViewState
  page_id
  selected_element_id: string | null
  ui_state: default | empty | error | loading
  fidelity: L1 | L2 | L3
  right_tab: source | map | prop
  ai_open: bool
  branch_id: string | null        # P0.5
  sketch_mode: bool               # P0.5
```

保真度：

| 级 | 行为 |
|----|------|
| L1 | 线框：去色 / 简化阴影（`lofi` class）；讨论结构 |
| L2 | 高保真：设计系统色与圆角；默认可交付观感 |
| L3 | 可交互：热区可点跳页 / 触发态（P0.5；P0 可显示按钮但 disabled 提示） |

四态：切换时重渲染当前页 `PageStateKit`；空态文案须含下一步暗示（产品文案规范）。

---

## 6. 右栏三 Tab

### 6.1 来源（source）

- 本次生成依据：结论 **已定** 列表（链到 `/make/:id?tab=decision`）
- **待确认**：结论 pending + 生成自检黄灯项
- 设计系统引用卡片（打开 DS 面板）
- （P0.5）影响面红/黄/绿摘要 → 回聊需求
- 警示：生成依据来自结论；改规则回结论，勿在画布改规则

### 6.2 文档对照（map）

- 原型为源、文档为投影
- 当前选中元素若有 `doc_clause_id`，高亮对应条款摘要
- 已映射元素列表；**缺口区**列出全部 orphan + pending 决策
- 文案：文档生成时自动列缺口

### 6.3 属性（prop）

- 主色 swatch、圆角 / 字号等（作用域：当前选中元素 props，无选中则页级默认）
- 松手写 Change + PATCH element props
- 警示：业务规则不在这里改

---

## 7. AI 改元素

### 7.1 交互

- FAB：「AI 修改「元素名」」；未选中时提示先选
- Dock：上下文名、快捷 chip、输入框、消息流
- Chip 示例：改成绿色 / 圆角大一点 / 文案改成「立即登录」 / 置灰不可点

### 7.2 契约

```text
POST /api/v1/needs/{id}/proto/patch
body: {
  message: string
  focus_element_id?: string
  page_id?: string
  branch_id?: string          # P0.5
}
→ {
  props_patch: { element_id → ElementProps }
  tree_patch?: ...            # 少用；P0 可只改 props
  change: Change
  assistant_text: string
}
```

- 经 `AiGatewayAdapter`；Prompt：`proto_patch.yaml`
- 结构化输出校验；失败 Self-Correction 一次
- 禁止返回可执行脚本 / 非白名单节点类型

### 7.3 舞台反馈

- 被改元素加 `edited` 态
- 选中加 `sel`；orphan 目标可加 `orphan` 描边

---

## 8. 定稿 / 重新生成 / 导出

### 8.1 定稿

```text
前置：proto_ready && status==explore
确认 Sheet：定稿后探索期自由试改收敛；仍可再开修订（规则：final 后 patch 需确认「开修订版」→ 回 explore 或升 version）
P0 简化：final 后仍允许 patch，但顶栏保持定稿；打包前以当前 DSL 快照为准
动作：POST .../proto/finalize → status=final, need.proto_final=true
定稿后主按钮变为「生成需求文档」
```

### 8.2 重新生成（··· 菜单）

- 二次确认：将基于**当前结论版本**重生成，未合并变更可丢失或迁入 Change 摘要
- `POST .../proto/generate?mode=replace` → version+1，status=explore，清空或归档旧 branch

### 8.3 导出（P0）

- 下载当前 `ProtoDocument` JSON
- （P0.5）PNG 整页导出

---

## 9. 缺口与打包门禁

| 缺口来源 | severity | 说明 |
|----------|----------|------|
| element.doc_clause_id == null | red（打包） | orphan 元素 |
| decide_status == pending | yellow / red 按配置 | 如账号锁定 |
| 文档生成后仍 gap | red | 与 Doc.gaps 对齐 |

画布 alert：`N 个元素文档尚未描述 · M 个状态待决策` +「查看」打开缺口列表。

探索稿：`package.create` → `PROTO_NOT_FINAL`。  
定稿但有 red orphan：文档应生成 gap；打包策略见父规格（阻断）。

---

## 10. 与会话 / 文档的衔接

| 入口 | 行为 |
|------|------|
| 工作区命令「生成原型」 | ProtoAgent.generate → 探索稿；消息插 proto 卡；可「打开画布」 |
| 工作区「改原型」 | 跳转 `/design/:id` |
| next_action=定稿 | 跳转画布并高亮定稿按钮 |
| 画布定稿后「生成需求文档」 | DocAgent；输入 = 定稿 Proto + Decision + Changes |
| 元素映射 | Doc 条款 `source_refs` 含 `element_id`；orphan → Doc.gaps |

**同源规则**：改页面结构 / 文案优先 AI patch 或属性；改业务规则（频控、锁定策略）回结论采纳后再 regenerate 或 doc-fix。

---

## 11. 设计系统（DS）

```text
DesignSystem
  id, name, ver, source (蓝湖…), updated_at
  colors[], fonts[], tokens[], components[], rules[]
  usage: { needs, protos }
```

- 生成原型时注入 DS tokens 到 FrameTree / 默认 props
- P0：只读面板 + 引用展示
- P0.5：同步蓝湖规范、冲突「有更新」提示

---

## 12. P0.5 扩展（规格预留，本期不实现）

### 12.1 分支试稿

- ··· → 从当前页开分支 B；chip「分支 B · 试稿」
- 改色/圆角只写 overlay；提示主稿不被被动
- 合并：overlay 打进主 props + Change(kind=合并)；丢弃：status=discarded

### 12.2 手绘转正

- 框选草稿 → `sketch_placeholder` →「转正」调 Agent 按 DS 生成 button 等节点 + 新 Element（默认 orphan）
- 对齐原型 tldraw Make Real 心智，实现可用简易矩形示意，不强制上 tldraw

### 12.3 可用性测试

- 任务、完成率、A/B（主稿 vs 分支）、热区、卡点 → 可一键转 Change
- 数据模型见原型 `DB.usertest`；独立 API 后续立项

### 12.4 L3 可交互

- 元素 `interactions[]`：`onClick → navigate(page_id) | setState(error)`  
- 分享页 Mock 可复用同一渲染器只读模式

---

## 13. API 补充（画布专用）

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/needs/{id}/proto` | 完整 ProtoDocument |
| POST | `/needs/{id}/proto/generate` | 生成 / 再生 |
| PATCH | `/needs/{id}/proto/elements/{elId}` | 手改 props |
| POST | `/needs/{id}/proto/patch` | AI 自然语言改 |
| POST | `/needs/{id}/proto/finalize` | 定稿 |
| GET | `/needs/{id}/changes` | 变更列表 |
| GET | `/needs/{id}/proto/gaps` | orphan + pending |
| POST | `/needs/{id}/proto/branches` | P0.5 |
| POST | `/needs/{id}/proto/branches/{bid}/merge` | P0.5 |

---

## 14. 前端组件拆分（建议）

```text
components/proto-canvas/
  canvas-shell.tsx          # top + alert + 三栏
  page-list.tsx
  element-list.tsx
  stage-phone.tsx           # mock 渲染器
  state-toolbar.tsx         # 四态
  fidelity-switch.tsx
  right-panel-source.tsx
  right-panel-map.tsx
  right-panel-props.tsx
  ai-dock.tsx
  gap-sheet.tsx
  change-log-sheet.tsx
  finalize-confirm.tsx
lib/proto/
  render-tree.ts            # FrameNode → React
  types.ts                  # 与 Pydantic 对齐
```

单文件 &lt; 500 行；渲染器与 API types 严格对齐。

---

## 15. 测试要点

1. 无原型打开画布 → 空态回会话。  
2. orphan 元素清单红点与 gaps API 一致。  
3. 探索稿 finalize 前 package 403。  
4. AI patch 只改 focus 元素 props，并新增 Change。  
5. 四态切换不丢失 selected_element（若该态仍存在）。  
6. L1/L2 class 切换可测。  
7. 双 Need 画布数据隔离。  
8. （P0.5）分支中改色不写主稿直至 merge。

---

## 16. 开放决策（已写入默认）

| 项 | 默认 |
|----|------|
| 渲染引擎 | Proto DSL + React 白名单组件 |
| 定稿后是否允许静默再改 | 允许 patch，保持 final；重大结构建议 regenerate |
| orphan 打包 | 经 Doc.gaps 红级阻断（父规格） |
| 视口 | 375×812 单机框；多设备 P0.5+ |
| 分支 / 手绘 / Quant-UX / L3 | P0.5 |

若需改默认，先改本文再改实现计划 Task E.5 / D.*。
