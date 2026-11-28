# PM AI 工作台 P0（主闭环竖切）实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 先按确认原型用 Next.js 还原工作台 UI（可 Mock）；再完整交付知识库（前后端按详设 P0 列）；随后补齐流水线 API/Agent 并接线，打通主闭环。

**Architecture:** `web/`（Next.js App Router + Tailwind + shadcn/ui）优先；早期页面读 `web/src/lib/mock/`（由 `docs/prototype-workbuddy` 领域数据移植）。`api/`（FastAPI）在 **Wave K** 起为知识库上真实存储与检索；其余领域 API 在 **Wave D+** 接线替换 Mock。LLM 只经 `AiGatewayAdapter`。

**Tech Stack:** Next.js 15 + Tailwind + shadcn/ui；Python 3.12 + FastAPI + SQLAlchemy 2 + Alembic + PostgreSQL + Redis；Pydantic v2；SSE；pytest + httpx；Prompt 于 `services/ai_engine/prompts/`。

**设计规格：** [`../specs/2026-11-05-pm-ai-workbench-pipeline-design.md`](../specs/2026-11-05-pm-ai-workbench-pipeline-design.md)  
**画布详设：** [`../specs/2026-11-05-proto-canvas-design.md`](../specs/2026-11-05-proto-canvas-design.md)  
**知识库详设：** [`../specs/2026-11-05-knowledge-library-design.md`](../specs/2026-11-05-knowledge-library-design.md)

## P0 执行优先级（人工拍板 · 必须遵守）

| 次序 | 内容 | 对应 Wave | 里程碑 |
|------|------|-----------|--------|
| **1** | 按原型用项目技术栈实现**工作台 UI**（Mock 可交互） | A → U | **UI 可走查** |
| **2** | **知识库完整功能**（详设 P0 列前后端全做完并接线） | K | **知识库可验收** |
| 3 | 其余领域 API / Agent / 主闭环接线 | D → P → F | 主闭环端到端 |

未完成次序 1 不得开始次序 2；未完成次序 2 的知识库验收前，不插入其它业务 Agent 大块开发（除 A 中为 K 预留的最小 db/health）。

## Global Constraints

- 前端：仅 Next.js + Tailwind + shadcn/ui；单文件 &lt; 500 行；TypeScript 严格，禁止 `any`。
- UI 对照：`docs/prototype-workbuddy/` 信息架构与主交互；不嵌入静态原型站。
- Wave U：允许 Mock；交互状态（stage、orphan、定稿提示等）须在前端可演示。
- Wave K：落实知识库详设 **§8 P0 列全部**；飞书真连 / 向量 / L3 强制路由仍属 P0.5。
- 后端：FastAPI 模块化单体；P0 不拆微服务。
- AI：只经 `AiGatewayAdapter`；Key 不入库不下发；Prompt 外置。
- 产品：一条需求一条流水线；探索稿不可打包；结论长在需求上；`skip_ui_link` / `skip_tracking`。
- Think：P0 仅 `solo`。
- 废止：RequirementSpec 完备度 / 双栏 HTML 主路径。
- **人工门禁**：每微任务完成后停止，等人审 Pass 再下一项。

## 文件地图

```text
pm-ai-workbench/
├── docs/prototype-workbuddy/     # 对照原型（只读）
├── web/
│   ├── src/app/(shell)/…         # today think make inbox library settings
│   ├── src/app/design/[id]/
│   ├── src/app/share/[id]/
│   ├── src/components/…
│   ├── src/lib/mock/             # Wave U 数据与动作
│   └── src/lib/api.ts            # Wave K+ 起接真实 API
├── api/                          # Wave K 起充实；A 仅 health/db 可选
├── services/ai_engine/prompts/
├── docker-compose.yml
└── docs/…
```

## 规则

1. 严格按下方 Wave 序号；**一次只做一个微任务**。
2. 用「任务交付模板」输出后等待 **Pass**。
3. Active 优先终点：`U.*` 完成 → `K.*` 完成；再开 `D+`。

## 任务交付模板

```markdown
### 任务交付: Tx.y — <标题>

#### 1. 改动文件列表
| 路径 | 操作 |

#### 2. 逐文件改动说明
| 路径 | 说明 |

#### 3. 需人工补充或完善
- [ ] …

#### 4. 如何测试
1. …
2. 预期：…

#### 5. 执行者自测摘要
- 已跑命令与结果：…
```

---

# 次序 1 — 工作台 UI

## Wave A — 前端工程脚手架

### Task A.1: Next.js + Tailwind + shadcn 脚手架

**Files:**
- Create/ensure: `web/package.json`、App Router、`tailwind`、`components.json`（shadcn）、基础 `globals.css` CSS 变量（贴近原型色板，避免紫系默认）
- Create: `.env.example`（`NEXT_PUBLIC_API_BASE` 可稍后）
- Optional: 根目录说明 `cd web && npm run dev`

- [ ] **Step 1:** `web` 可启动；首页占位。
- [ ] **Step 2:** 接入 shadcn 基础组件（Button、Sheet、Dialog、Input、Toast 等按需）。
- [ ] **Step 3:** 停 · 等人审。

**完成标准：** 本地打开工作台空白壳无报错。

---

### Task A.2: Mock 数据层（移植原型领域）

**Files:**
- Create: `web/src/lib/mock/db.ts`（needs/threads/inbox/library/proto/doc/… 精简自 `docs/prototype-workbuddy/js/data.js`）
- Create: `web/src/lib/mock/stage.ts`（`computeStage` / `nextAction` 对齐原型）
- Create: `web/src/lib/mock/types.ts`

- [ ] **Step 1:** 类型与最小演示数据可 import；双 Need 状态字段独立。
- [ ] **Step 2:** 单测或脚本断言 `nextAction` 矩阵若干例。
- [ ] **Step 3:** 停 · 等人审。

---

## Wave U — 按原型还原工作台页面（Mock）

### Task U.1: Shell 布局与主导航

**Files:**
- `web/src/app/(shell)/layout.tsx`；`components/shell/sidebar.tsx`、`app-toast.tsx`
- 路由：`/today` `/think` `/make` `/inbox` `/library` `/settings`

- [ ] **Step 1:** 左栏品牌 + 导航 + 底栏入口；当前路由高亮；主区 `#app` 等价。
- [ ] **Step 2:** 对照原型侧栏走查；停 · 等人审。

---

### Task U.2: 首页 Today

**Files:** `components/today/*`；`app/(shell)/today/page.tsx`

- [ ] **Step 1:** 问候/概览、继续事项（stage-tag + next）、待办跳转；工具台可占位卡片。
- [ ] **Step 2:** 停 · 等人审。

---

### Task U.3: 聊需求（列表 + solo 会话 UI）

**Files:** `components/think/*`；`/think`、`/think/[id]`

- [ ] **Step 1:** 时间分组列表；会话气泡；右侧抽屉（结论摘要/来源占位）；底部已挑点条。
- [ ] **Step 2:** Mock 发送追加消息（可固定回复，不必真 SSE）。
- [ ] **Step 3:** 「生成需求」Mock 创建 need 并跳转 `/make/[id]`。
- [ ] **Step 4:** 停 · 等人审。

---

### Task U.4: 需求池 + 工作区 + 深 Tab

**Files:** `components/need-workspace/*`；`/make`、`/make/[id]`

- [ ] **Step 1:** 列表 next chip；工作区三栏（消息 / 命令条 / 产物栏）。
- [ ] **Step 2:** Mock 命令切换 proto/doc 卡；结论增量卡可采纳进 Mock decision。
- [ ] **Step 3:** `?tab=decision|ui|diagram|doc|pkg` 最小深视图（ui/diagram 可空态）。
- [ ] **Step 4:** 停 · 等人审。

---

### Task U.5: 原型画布 UI（详设 P0 交互 · Mock DSL）

**规格：** 画布详设 P0 列（不做分支/手绘/L3/Quant-UX）。

**Files:** `app/design/[id]/page.tsx`；`components/proto-canvas/*`；`lib/proto/*`

- [ ] **Step 1–4:** 同原 E.5 步骤，数据来自 Mock Proto；AI dock 本地改 props + Change。
- [ ] **Step 5:** 空态 / orphan / 探索稿提示 / 定稿 chip；停 · 等人审。

---

### Task U.6: 收集箱 + 分享页 + 设置壳 + ⌘K 壳

**Files:** inbox、share、settings、`components/shell/command-search.tsx`

- [ ] **Step 1:** Inbox 列表/打标/录入/去聊（Mock）。
- [ ] **Step 2:** Share 只读 + 留言 Mock；Settings 分区只读占位。
- [ ] **Step 3:** ⌘K Dialog 按 Mock 索引跳转。
- [ ] **Step 4:** 停 · 等人审。

---

### Task U.7: 知识库页 UI 壳（先页面，后 Wave K 接线）

> 次序 1 需覆盖导航可达的知识库页面；**完整业务能力在 Wave K**。本任务用 Mock 列表跑通布局。

**Files:** `app/(shell)/library/page.tsx`；`components/library/*`（可先接 Mock）

- [ ] **Step 1:** 左导航全部/业务线/设计系统/历史需求 + 类型筛 + 搜索 + 条目卡（Mock）。
- [ ] **Step 2:** 停 · 等人审。

---

### Task U.8: UI 走查里程碑

- [x] **Step 1:** 按原型主路径点点通（Mock）：今日 → 聊需求 → 需求工作区 → 画布 → 文档 Tab → 分享；知识库页可浏览。
- [x] **Step 2:** 记录与原型差异清单；无阻断则标记 **「次序 1 · UI 可走查」Pass**。
- [x] **Step 3:** 停 · 等人审。**（完成后方可进入次序 2）** · **已 Pass 2026-11-05**

---

# 次序 2 — 知识库完整功能

> 权威：[`2026-11-05-knowledge-library-design.md`](../specs/2026-11-05-knowledge-library-design.md)  
> 「完整」= 详设 **§8 P0 列** + **§7 API** + UI 全部接线；不含 §8 的 P0.5+（真飞书、向量、L3 强制、MCP）。

## Wave K — 知识库

### Task K.0: API 最小运行时（为知识库服务）

**Files:**
- `docker-compose.yml`（postgres；redis 可选）
- `api/` FastAPI + Alembic + `GET /health`
- `web` 代理或 `NEXT_PUBLIC_API_BASE`

- [x] **Step 1:** Compose up；health 绿；pytest health。
- [x] **Step 2:** 停 · 等人审。**已 Pass 2026-11-10**

---

### Task K.1: BizLine 种子 + 授权模型（开发态全开）

**Files:** biz_line models；`GET /api/v1/biz-lines`；seed 对齐详设名单；`UserBizLineGrant` 表可建，开发默认全授权

- [x] **Step 1:** 列表返回启用业务线；单测种子数量。
- [x] **Step 2:** 停 · 等人审。**已 Pass 2026-11-10**

---

### Task K.2: LibraryItem / Citation / RetrievalLog + CRUD API

**Files:** 按详设 §3、§7

- [x] **Step 1:** 迁移 + schemas。
- [x] **Step 2:** `nav` / `items` / `items/{id}` / `POST`（手建+上传）/ `PATCH`。
- [x] **Step 3:** 种子：多业务线资料、L3、stale、public/design。
- [x] **Step 4:** 停 · 等人审。**已 Pass 2026-11-10**

---

### Task K.3: 检索鉴权 + retrieve + 引用重算

**Files:** `knowledge/retrieve.py`；citations / recalc

- [ ] **Step 1:** 跨库静默召回单测失败场景必须红。
- [ ] **Step 2:** `POST /library/retrieve` + RetrievalLog；`NO_BIZ_LINE`。
- [ ] **Step 3:** citations 列表；recalc-refs。
- [ ] **Step 4:** 停 · 等人审。

---

### Task K.4: 归档 Need 投影 + 设计系统 API

**Files:** need 归档字段最小集（若尚无 Need 表：先建瘦 Need：id/name/biz/archived/archive_meta）；`GET design-system`；`connector-status` stub

- [x] **Step 1:** 归档投影出现在 `kb=need` 与对应 biz。
- [x] **Step 2:** DS 与连接器 stub。
- [x] **Step 3:** 停 · 等人审。

---

### Task K.5: 知识库 UI 接线 + 完整交互

**Files:** 将 `components/library/*` 从 Mock 切到 `lib/api.ts`；upload/citations Sheet 真调

- [x] **Step 1:** 导航计数、类型 chip、搜索、密级 Chip、stale+重算、跳原文/查看引用。
- [x] **Step 2:** 上传/手建；设计系统面板读 API；历史需求打开 `/make/:id`（无工作区后端时仅 Mock 页或 404 友好）。
- [x] **Step 3:** 对照详设 §10 测试要点逐条验收。
- [x] **Step 4:** 停 · 等人审。**（完成则「次序 2 · 知识库可验收」）**

---

### Task K.6: AiGatewayAdapter stub（供后续 Agent；本波可只 ping）

**Files:** `api/app/agents/gateway.py`；设置页「测试连接」可调

- [x] **Step 1:** stub chat + health ping；测试通过。
- [x] **Step 2:** 停 · 等人审。

---

## Wave K.R — 知识库检索升级（切片 · 向量 · 混合 · Rerank）

> 权威：[`../specs/2026-11-11-knowledge-retrieval-upgrade-design.md`](../specs/2026-11-11-knowledge-retrieval-upgrade-design.md)  
> 计划：[`2026-11-11-knowledge-retrieval-upgrade.md`](./2026-11-11-knowledge-retrieval-upgrade.md)  
> K.R.6 收尾：[`2026-11-12-kr6-backfill-search-submit.md`](./2026-11-12-kr6-backfill-search-submit.md) · spec [`../specs/2026-11-12-kr6-backfill-search-submit-design.md`](../specs/2026-11-12-kr6-backfill-search-submit-design.md)

- [x] K.R.1–K.R.6 已落地（人工 Pass；K.R.6 见收尾计划）

---

# 次序 3 — 流水线 API 与接线（知识库完成后再开）

## Wave D — 领域核心（Need / Decision / Chat）

### Task D.1: Need CRUD + stage / next_action

（同原 B.1；完成后前端 `/make` 可切 API。）

- [x] **Step 1:** Need 表字段补齐（stage flags / owner / next_action）；CRUD API。
- [x] **Step 2:** stage / next_action 计算与单测。
- [x] **Step 3:** 停 · 等人审。

### Task D.2: Decision 采纳

- [x] **Step 1:** Decision 表 + GET/PATCH；accept/reject delta 写入 decided/rejected。
- [x] **Step 2:** 采纳后 `Need.has_decision=true`；单测。
- [x] **Step 3:** 停 · 等人审。

### Task D.3: NeedChat 消息

> Spec: [`../specs/2026-11-24-d3-needchat-messages-design.md`](../specs/2026-11-24-d3-needchat-messages-design.md)  
> Plan: [`2026-11-24-d3-needchat-messages.md`](./2026-11-24-d3-needchat-messages.md)

- [x] **Step 1:** `need_messages` + GET/POST dual-write + attach system opener + pytest.
- [x] **Step 2:** `ApiNeedWorkspace` chat shell + shortcuts.
- [x] **Step 3:** 停 · 等人审。

---

## Wave P — Think / Inbox / Proto / Doc / Package

### Task P.1: Thread + ThinkAgent SSE（solo）

### Task P.2: attach-need

### Task P.3: Inbox API 接线

### Task P.4: Proto generate / patch / finalize

> Spec: [`../specs/2026-11-25-p4-proto-generate-finalize-design.md`](../specs/2026-11-25-p4-proto-generate-finalize-design.md)  
> Plan: [`2026-11-25-p4-proto-generate-finalize.md`](./2026-11-25-p4-proto-generate-finalize.md)  
> Note: NL patch 见 P.4.b

- [x] **Step 1:** protos + generate/GET + stub agent + pytest
- [x] **Step 2:** PATCH + finalize + NeedChat 真生成
- [x] **Step 3:** 画布 API 读写 + 定稿
- [x] **Step 4:** 停 · 等人审

### Task P.4.b: Proto NL patch + AI dock

> Spec: [`../specs/2026-11-25-p4b-proto-nl-patch-design.md`](../specs/2026-11-25-p4b-proto-nl-patch-design.md)  
> Plan: [`2026-11-25-p4b-proto-nl-patch.md`](./2026-11-25-p4b-proto-nl-patch.md)

- [x] **Step 1:** `POST .../proto/patch` + stub agent + pytest
- [x] **Step 2:** 画布 AI dock 接线
- [x] **Step 3:** 停 · 等人审

> **Proto-Gen+**（已收口）：Spec [`../specs/2026-11-26-proto-gen-plus-design.md`](../specs/2026-11-26-proto-gen-plus-design.md) · Plan [`2026-11-26-proto-gen-plus.md`](./2026-11-26-proto-gen-plus.md)

> **一期后续（Gen+ 之后执行权威）：** [`2026-11-28-phase1-follow-on.md`](./2026-11-28-phase1-follow-on.md)（W1 Edit → W2 Ix → W3 Doc/Gaps → W4 Ver/Share → W5 Trace）· 差距 [`../specs/2026-11-28-dsl-phase1-gap.md`](../specs/2026-11-28-dsl-phase1-gap.md)

### Task P.5: Doc generate + gaps

> 排入 follow-on **W3**（Edit 之后起规格；不再无序暂缓）

### Task P.6: Package + Share

> 与 follow-on **W4** 对齐：分享钉版本优先于大而全 Package

### Task P.7: 主闭环 API 一条龙 + UI 冒烟（替换 Mock）

### Task P.8: Think/Doc 调用 `library/retrieve` 注入

---

## Wave T — 聊需求 P0（solo）

> T1 spec: [`../specs/2026-11-13-think-t1-thread-api-design.md`](../specs/2026-11-13-think-t1-thread-api-design.md)  
> T1 plan: [`2026-11-13-think-t1-thread-api.md`](./2026-11-13-think-t1-thread-api.md)  
> T2 spec: [`../specs/2026-11-17-think-t2-agent-sse-design.md`](../specs/2026-11-17-think-t2-agent-sse-design.md)  
> T2 plan: [`2026-11-17-think-t2-agent-sse.md`](./2026-11-17-think-t2-agent-sse.md)  
> T3 spec: [`../specs/2026-11-17-think-t3-attach-need-design.md`](../specs/2026-11-17-think-t3-attach-need-design.md)  
> T3 plan: [`2026-11-17-think-t3-attach-need.md`](./2026-11-17-think-t3-attach-need.md)  
> T3.b spec: [`../specs/2026-11-18-think-t3b-decision-delta-design.md`](../specs/2026-11-18-think-t3b-decision-delta-design.md)  
> T3.b plan: [`2026-11-18-think-t3b-decision-delta.md`](./2026-11-18-think-t3b-decision-delta.md)  
> T4 spec: [`../specs/2026-11-19-think-t4-retrieve-drawer-design.md`](../specs/2026-11-19-think-t4-retrieve-drawer-design.md)  
> T4 plan: [`2026-11-19-think-t4-retrieve-drawer.md`](./2026-11-19-think-t4-retrieve-drawer.md)

- [x] T1 Thread API + `/think` 接线
- [x] T2 ThinkAgent SSE
- [x] T3 attach-need（挂新需求；delta 另规格）
- [x] T3.b Decision delta（/think 启发式卡）
- [x] T4 retrieve 抽屉

---

## Wave F — 打磨（可选）

- 设置活数据；⌘K 接 `/search`
- 归档只读；doc fix_clause
- README 快速开始

---

## 依赖顺序（摘要）

```text
次序1:  A.1 → A.2 → U.1 → U.2 → U.3 → U.4 → U.5 → U.6 → U.7 → U.8
次序2:  K.0 → K.1 → K.2 → K.3 → K.4 → K.5 → K.6
次序3:  D.1 → D.2 → D.3 → P.1 … P.8 → (F)
```

---

## Self-Review

| 优先级 | 覆盖 |
|--------|------|
| 1 工作台 UI | Wave U 全路由 + Mock 可走查 |
| 2 知识库完整 | Wave K = 详设 P0 列 + §7 API + UI 接线 |
| 主闭环后置 | Wave D/P，不挡在 K 前 |
| 画布 | U.5 Mock；P.4 读写 + P.4.b NL patch / AI dock 已接 |
| 不照搬旧标签检索 | K.3 按业务线库 |
