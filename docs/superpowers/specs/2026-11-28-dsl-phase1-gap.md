# DSL 一期需求差距整理（对照补充说明）

- **状态**：Accepted（2026-11-28）
- **日期**：2026-11-28
- **对照文档**：`通用产品经理工作台-DSL架构研发补充说明.md`（一期 F01–F09）
- **现行路线图**：[`2026-11-26-proto-capability-roadmap-design.md`](./2026-11-26-proto-capability-roadmap-design.md)
- **画布详规**：[`2026-11-05-proto-canvas-design.md`](./2026-11-05-proto-canvas-design.md)
- **已收口切片**：P.4 / P.4.b / Proto-Gen+（[`2026-11-26-proto-gen-plus-design.md`](./2026-11-26-proto-gen-plus-design.md)）
- **进行中**：Proto-Edit ✅ 已实现（见 §8.4；下一刀 follow-on **W2 Ix-min**）
- **后续实现计划**：[`../plans/2026-11-28-phase1-follow-on.md`](../plans/2026-11-28-phase1-follow-on.md)（Gen+ 后一期波次权威顺序）

---

## 0. 文档对齐关系

| 来源 | 一期重心 |
|------|----------|
| 新补充说明 | F01–F09；把「局部 AI 改、基础交互、模拟数据、版本差异」**提前到一期** |
| 现行路线图 | Gen+ → Edit → Ix → Ver；D2C / DSL 双向面板 / 截图逆向本期不做 |

**冲突点：** 新文档一期范围 **宽于** 现行切片（尤其 F06 可运行交互、F08 版本评审、F03 多对多原型）。下文按新文档验收口径标状态，并注明与现路线图的映射。

**图例：** ✅ 已落地 · 🟡 部分 · ❌ 未做 · ⏸ 明确后置

**Proto 专章：** 凡涉及原型 DSL / 画布 / 生成 / 改稿 / 交互 / 版本的条目，详见 **§8**；§1 表中 F03–F09 仅保留摘要，避免与专章重复。

---

## 1. 一期功能 F01–F09（摘要）

| 编号 | 功能 | 状态 | 与 Proto 关系 |
|------|------|------|----------------|
| **F01** | 项目与需求管理 | 🟡 | 弱：Need 承载 `proto_ready` / `proto_final`；无项目实体 |
| **F02** | 结论与决策 | 🟡 | 中：generate 依赖已确认 Decision |
| **F03** | 新建 / 引用 / 复用原型 | ❌ | **强** → §8.2 / §8.5 |
| **F04** | 生成与统一设计 | 🟡 | **强** → §8.1 / §8.2 |
| **F05** | 人工与 AI 连续编辑 | 🟡 | **强** → §8.1 / §8.4 |
| **F06** | 数据 / 状态 / 可运行交互 | ❌~🟡 | **强** → §8.5 Proto-Ix |
| **F07** | 双向追溯与影响分析 | ❌~🟡 | 中：元素 `docClauseId` / orphan → §8.5 |
| **F08** | 版本、评审与交付 | ❌ | **强** → §8.5 Proto-Ver |
| **F09** | 检查与缺口 | ❌ | 中：定稿检查 + P.5 gaps → §8.5 |

### 1.1 非 Proto 域（F01 / F02）明细

| 编号 | 已有 | 缺口 |
|------|------|------|
| **F01** | Need CRUD、阶段 / `next_action`、Inbox / 会话 attach、列表与工作区 UI；业务线 `biz_code` | **无独立「项目」实体**；负责人 / 优先级 / 归档 / 检索排序不完整；双项目同名互不影响未建 |
| **F02** | Decision 采纳 / 否决、NeedChat、生成用已确认结论 | 待决策在原型关联位「可见」、AI 假设可识别 / 可改、依据修订史不完整 |

---

## 2. 数据与接口（补充说明 §3）

| 域 | 状态 | 说明 |
|----|------|------|
| 需求与结论 | 🟡 | Need + Decision 有；缺项目 ID、完整决策修订、多状态细度 |
| **原型及组件** | 🟡 | 见 **§8.3** |
| **行为与规则** | ❌ | 见 **§8.5**（Ix） |
| 关联与交付 | ❌ | 结论 ↔ 节点 ↔ 文档条款关联弱；无交付版本钉扎 |
| **变更写入批次** | 🟡 | props 服务端合并；无批次 ID / 冲突检测 → §8.4 Edit 可局部加强 |
| 权限 | ❌ | 无项目级编辑 / 评论 / 查看；分享授权未落地 |
| 扩展兼容 | 🟡 | 未知 props / 节点可过滤或占位；无正式组件注册与格式迁移 |
| 后置（补充说明已写） | ⏸ | 截图逆向、多人实时、插件市场、多框架 D2C |

---

## 3. 跨场景验收（补充说明 §4）就绪度

| 场景 | 就绪 | Proto 相关缺口 |
|------|------|----------------|
| 桌面经营分析看板 | ❌ | 缺多需求共页、口径影响、真筛选空态（F03 / F06 / F07） |
| 移动端内容浏览 | 🟡 | Gen+ 可出 H5 结构；缺收藏态交互、评论锚点（F06 / F08） |
| 内部工单流转 | ❌ | 角色 / 审批规则 / 送审钉版本（F06 / F08） |
| 新组件与旧数据 | ❌ | 无组件注册升级路径（F04 / 扩展兼容） |

---

## 4. 建议交付顺序（补充说明 §5 × 现状）

```text
已完成底座：Need / Decision / Chat
           + Proto generate / finalize
           + props NL patch
           + Gen+（FrameTree / h5·admin）

下一刀（进行中拍板）：Proto-Edit
  = tree-patch + 单步 Undo + Dock 样式/结构
  → 补齐 F05 主体（§8.4）

紧随：
  · 数据契约收紧（项目 / 多原型关联 — 拍板 F01 / F03）
  · Proto-Ix → F06
  · 追溯轻量 → F07 切片
  · P.5 Doc gaps + 定稿检查 → F09
  · Proto-Ver + Package / Share → F08
```

### 4.1 需尽快产品拍板的分歧

1. **F01「项目」**：一期是否新建 Project，还是继续用 biz_line / 单租户近似？  
2. **F03 多对多原型**：是否仍坚持「一 Need 一 proto」，还是一期必须多方案 / 共页？  
3. **F06 / F08 提前**：按新文档进一期，还是维持路线图 Edit → Ix → Ver？

---

## 5. 一句话结论

当前完成的是 **「单需求流水线：结论 → 可分层探索稿 → props 级 AI 改 → 定稿门禁」**。

相对新一期说明书：**结构生成（F04 大部）已有，局部结构编辑（F05）刚设计未做，可运行交互 / 多原型关联 / 版本评审 / 缺口检查（F06–F09）及项目边界（F01 / F03）仍是主缺口。** Proto 能力明细与待办见 **§8**。

---

## 6. 与仓库切片对照（速查）

| 仓库波次 | 对应新文档 | 状态 |
|----------|------------|------|
| Wave U / D / T | F01 / F02 部分 | 🟡 |
| Wave K | 知识库底座；支撑 F07 检索雏形 | 🟡 |
| P.4 / P.4.b | F04 雏形 + F05 props | ✅ 基线 |
| Proto-Gen+ | F04 结构增强（中台 / H5） | ✅ 已收口 |
| Proto-Edit | F05 结构局部改 + Undo | ✅ |
| Proto-Ix | F06 | ❌ |
| Proto-Ver + Package | F08 | ❌ |
| P.5 Doc | F09 + 文档 | ❌（门槛 ≥ Gen+ 已满足，可插入） |
| D2C / DSL 双向面板 / 截图逆向 | 补充说明「后续建设」 | ⏸ |

---

## 8. Proto 原型功能专章

> 本章集中整理补充说明中所有与 **原型 DSL / 画布 / 生成 / 改稿 / 交互 / 版本** 相关的内容，对照仓库实现与路线图切片，便于拆任务与验收。

### 8.1 已完成（可验收）

#### 8.1.1 持久化与状态

| 能力 | 实现要点 | 对应 |
|------|----------|------|
| 每 Need 至多一份原型 | 表 `protos`（`need_id` UNIQUE）+ JSONB `document` | P.4 |
| 探索 / 定稿 | `status=explore\|final`；`Need.proto_ready` / `proto_final` | P.4 |
| 版本号 | `document.version`；**仅 generate 成功覆盖时 +1**；手改 / NL props **不升版** | P.4 / P.4.b |
| camelCase DSL | 与 FE `ProtoDocument` 对齐入库 / 出站 | P.4 |

#### 8.1.2 API（已落地）

| 方法 | 路径 | 行为 |
|------|------|------|
| POST | `/api/v1/needs/{id}/proto/generate` | 需 Decision；可选 body `{ layoutIntent?: "h5"\|"admin" }`；stub/live；写 explore |
| GET | `/api/v1/needs/{id}/proto` | 读当前文档（含无 tree 旧稿） |
| PATCH | `/api/v1/needs/{id}/proto` | 整文档替换；explore only；**不强制** tree |
| POST | `/api/v1/needs/{id}/proto/patch` | NL **props** 级；服务端白名单合并 + `changes[]` |
| POST | `/api/v1/needs/{id}/proto/finalize` | → final；403 后再 generate/patch |

**错误码（已用）：** `NO_DECISION` · `PROTO_FINAL` · `PROTO_NOT_FOUND` · `PROTO_INTENT` · `PROTO_VALIDATE` · NL 侧 `PATCH_*`

**未落地路由（规划中）：** `POST .../proto/tree-patch` · `POST .../proto/undo`（§8.4）

#### 8.1.3 生成（Proto-Gen+）

| 能力 | 说明 |
|------|------|
| FrameTree | `pages[].tree` + `elements[]`；叶子 `bindElementId` |
| layoutIntent | `h5`（默认）/ `admin`；viewport `375×812` / `960×640` |
| 层级门禁 | admin：`header`+`sidebar`+`main`；h5：≥2 `section` 或 section+footer |
| 白名单 | 容器 `stack\|header\|sidebar\|main\|section\|footer`；叶子 `title\|subtitle\|field\|input\|button\|tip\|text\|spacer` |
| Stub | 双 fixture（h5 + admin）；pytest `test_proto_gen_plus.py` |
| Live | `AiGatewayAdapter` + `proto_generate.yaml` + 有限 self-correct；viewport **强制**按 intent 锁定 |
| NeedChat | `gen_proto` 走同一编排；**默认 h5**（无 intent UI） |

#### 8.1.4 画布与编辑（已有部分）

| 能力 | 说明 |
|------|------|
| API 画布 | `/design/{needId}` 读写真 DSL |
| 树渲染 | `frame-tree-stage`；有 tree 分层；无 tree 扁平兼容 |
| 视口 chrome | H5 手机顶栏；admin 桌面框（无 9:41） |
| 选中 + props 面板 | 叶子选中改 props；手改 PATCH |
| AI dock | 样式类 NL → `/proto/patch`；chip（如改绿）可测 |
| 变更摘要 | `document.changes[]`（ai / prop / system） |
| 四态壳 | default / empty / error / loading（演示级，非真交互模型） |

#### 8.1.5 与补充说明「沿用」条目对照

| 补充说明沿用项 | 现状 |
|----------------|------|
| 可视化画布 | ✅ API + Mock 双路径 |
| 组件树 | 🟡 有 FrameTree 渲染；**无独立图层树 / 大纲面板产品化** |
| 设计变量 | ❌ 未做 Token / DS（→ Proto-DS） |
| DSL 校验 | 🟡 generate 强校验；PATCH 弱；无定稿交互检查 |
| 交互预览 | ❌ 真跳转 / 弹层未做（→ Ix） |
| 快照 / 结构化 Diff | ❌（→ Ver） |
| 组件注册 | ❌ 硬编码白名单，非注册表 |

---

### 8.2 部分完成 / 差距（按 F03–F05 / F04）

| 补充说明要求 | 现状 | 差距等级 | 建议切片 |
|--------------|------|----------|----------|
| F03 一需求多页面 / 多候选方案 | 多 `pages[]` 可有；**仍一 Need 一 proto 行**；无「方案」实体 | ❌ 主缺口 | 需拍板：多 proto 行 vs page 级方案 |
| F03 一页面承载多需求 | 无 page↔need 多对多 | ❌ | 同 F03 模型拍板 |
| F03 生成前「新建 vs 改现有」 | 仅覆盖当前 explore | ❌ | Edit / F03 |
| F03 引用影响提示 / 复制新 ID | 无 | ❌ | F03 + F07 |
| F04 结论 + 规范 + 设备生成 | 有结论 + layoutIntent；无项目主题 / DS | 🟡 | Gen+ 已覆盖结构；DS 后置可交错 |
| F04 最小组件集（媒体 / 列表 / 表单 / 导航 / 反馈） | 仅最小容器 + 叶子；表格等靠 section 占位 | 🟡 | 白名单扩容或组件注册 |
| F04 移动 + 桌面 | ✅ h5 / admin | ✅ 结构级 | 主题色配置仍缺 |
| F05 选中页 / 区 / 组件手工改 | ✅ 元素级；区域级弱 | 🟡 | Edit 选区 focusNodeId |
| F05 NL 改结构 | ❌ 仅 props | ❌ | **Proto-Edit** |
| F05 变更建议列出对象、跨页确认 | 无建议预览态；直接生效 | ❌ | Edit 可先不做跨页确认 |
| F05 撤销 / 重做 | ❌ | ❌ | Edit：单步 Undo（已拍板）；Redo 可后置 |
| F05 失败保留原稿 | ✅ 校验失败不落库 | ✅ | — |

---

### 8.3 Proto DSL 数据契约（现状 vs 补充说明）

| 补充说明要求 | 现状字段 / 行为 | 缺口 |
|--------------|-----------------|------|
| 原型 ID、修订版本、DSL 格式版本 | `protos.id`、`version`；**无显式 schemaVersion** | 补 `dslVersion` / schema 迁移策略 |
| 页面与节点稳定 ID | `pages[].id`、`FrameNode.id`、`elements[].id` | 重命名保留 ID：约定有、工具链弱 |
| 组件类型及版本 | `FrameNode.type` 白名单字符串 | 无组件版本 / 注册表 |
| 布局、属性、设计变量 | tree 结构 + `ElementProps`；无 token ref | Proto-DS |
| 行为：事件 / 条件 / 动作 / 模拟数据 | 无 | Proto-Ix |
| 结论 / 文档关联 | `docClauseId`、orphan | 双向反查、规则共享 ID 未建 |
| 存量兼容 | 无 tree 旧稿可读可 PATCH | ✅；无自动升级 tree |

**权威形状（Gen+ 后）：**

```text
ProtoDocument
  needId, version, status, fidelity
  layoutIntent?: h5 | admin
  viewport: { w, h }
  pages[]: { id, name, order, tree?: FrameNode }
  elements[]: { id, pageId, name, role, docClauseId, props }
  changes[]
```

---

### 8.4 Proto-Edit（下一刀 · 已拍板摘要）

> 设计对话已锁定，**规格全文尚未落盘 Accepted**；实现未开始。落地后应开 `2026-*-proto-edit-design.md`。

| 项 | 决定 |
|----|------|
| 范围 | tree_patch + **单步** Undo + 画布焦点接 dock（整波，非 Edit.b） |
| API | `POST .../proto/tree-patch`；`POST .../proto/undo`；props 仍走 `/proto/patch` |
| tree_patch 粒度 | **子树替换** `{ targetNodeId, newSubtree, elementsDelta? }` |
| Undo | 服务端 `previousSnapshot`（上一成功改稿前文档）；props + tree-patch 成功均刷新快照 |
| Dock | **显式模式**：样式 → `/patch`；结构 → `/tree-patch` |
| 架构 | 新 `ProtoTreePatchAgent` + 服务端合并校验（白名单 / bind / pageId） |
| 非目标 | 多步历史、拖拽编辑器、DSL 面板、自动 intent 路由、RFC6902 ops 列表 |

**补齐 F05 的验收预期（Edit 后）：**

1. 结构模式下 NL 能增删 / 替换区块（中台三区或 H5 section）且画布可见  
2. Undo 一次回到改前；失败不落坏库  
3. 样式模式 props 行为回归不破  
4. final → 403  

---

### 8.5 未完成 Proto 能力（按波次）

| 能力包 | 补充说明 | 路线图波次 | 状态 | 备注 |
|--------|----------|------------|------|------|
| 局部结构 AI 改 + Undo | F05 提前项 | **Proto-Edit** | 🟡 设计中 | **下一实现波** |
| 设计变量 / 主题 / 组件库 | F04 规范 | Proto-DS | ❌ | 可与 Edit 后交错 |
| 模拟数据、导航、弹层、主/异路径预览 | F06 提前项 | **Proto-Ix** | ❌ | 与「可运行原型」强相关；拍板是否一期硬门槛 |
| 选中追溯结论；改规则反查 | F07 | 追溯切片（可挂 Doc/Edit） | ❌ | 现仅 orphan 红点 |
| 草稿恢复、批次版本、评审钉版本、Diff | F08 提前项 | **Proto-Ver** + Package | ❌ | 现仅 explore/final |
| 定稿检查（跳转 / 绑定 / 必填） | F09 | P.5 + 定稿门禁增强 | ❌ | Gen+ 后可开 Doc |
| 多原型 / 共页 / 引用复制 | F03 | 模型切片（待拍板） | ❌ | 影响数据模型，优先于 Ver |
| DSL↔画布双向面板 | 沿用项产品化 | Proto-Engine | ⏸ | 路线图本期不做 |
| D2C 多框架导出 | 后续建设 | Proto-D2C | ⏸ | 同左 |
| 截图逆向 / 多人实时 / 插件市场 | 后续建设 | — | ⏸ | 同补充说明 |

---

### 8.6 Proto 能力清单（勾选视角）

**造（Generate）**

- [x] 从 Decision 生成探索稿  
- [x] H5 / 中台结构（FrameTree）  
- [x] generate 结构校验 + stub 双样例  
- [ ] 生成前选择新建 / 改现有 / 引用页  
- [ ] 项目主题与设计规范注入  
- [ ] 组件注册表驱动生成清单  

**改（Edit）**

- [x] 手改整文档 PATCH  
- [x] NL 改 props + AI dock  
- [x] NL 子树替换 tree-patch  
- [x] 单步 Undo（服务端快照）  
- [x] Dock 样式 / 结构模式  
- [ ] 跨页 / 共享规则确认流  
- [ ] Redo / 多步 Undo  

**演（Ix）**

- [x] 四态 UI 壳（演示）  
- [ ] 模拟数据集绑定  
- [ ] 条件显隐 / 启用  
- [ ] 导航 / 弹层 / 提交反馈  
- [ ] 主路径 + 异常路径可重复演示  

**稳 / 交（Ver / Doc / Package）**

- [x] explore → final 门禁  
- [ ] 草稿自动恢复  
- [ ] 可回看版本 + Diff  
- [ ] 评审链接钉版本  
- [ ] 定稿缺口检查（F09）  
- [ ] 交付包绑定 proto 版本  

**关联模型（F03 / F07）**

- [x] Need ↔ 单 Proto  
- [x] 元素 `docClauseId` / orphan  
- [ ] Need ↔ Proto 多对多 / 多方案  
- [ ] 页面级多需求共载  
- [ ] 规则共享 ID 与影响分析  

---

### 8.7 建议的 Proto 研发次序

**已固化为程序级计划：** [`../plans/2026-11-28-phase1-follow-on.md`](../plans/2026-11-28-phase1-follow-on.md)

```text
W0 文档锁定 → W1 Proto-Edit（F05）
  → W2 Ix-min（F06）→ W3 Doc+Gaps（F09）→ W4 Ver+Share（F08）→ W5 Trace（F07）
  →（可选）W6 DS
后置：F01 Project · F03 多对多（见计划 H1/H2 默认假设）
```

§4.1 三项分歧的默认假设见计划 §1（H1–H3）；否决则先改计划再实现。

---

## 7. 修订记录

| 日期 | 说明 |
|------|------|
| 2026-11-28 | 初稿：对照补充说明与仓库现状整理差距 |
| 2026-11-28 | 增补 §8 Proto 专章：已完成 API/Gen+/画布、Edit 拍板、未完成波次与勾选清单 |
| 2026-11-28 | 挂接后续计划 `2026-11-28-phase1-follow-on.md`；§8.7 与波次对齐 |
| 2026-11-28 | Proto-Edit 落地：勾选 tree-patch / Undo / Dock |
