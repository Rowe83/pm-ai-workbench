# PM AI Workbench — 项目现状、功能大纲、后续计划与待优化清单

> 更新日期：2026-12-02（截至 W3 Doc+Gaps 收口 `dbd1dcf`）

---

## 1. 当前进度总览

项目围绕「一条需求一条流水线」主轴推进，目前已完成 **P0 基础流水线** 及一期后续的 **W0–W3** 四个波次（达成里程碑 **M0–M3**）：

| 波次 | 主题 | 状态 | 核心交付 |
|------|------|------|----------|
| P0 | 流水线基线 | ✅ 已完成 | 业务线、知识库、Think 聊需求、Decision 沉淀、Need 工作区、Proto 生成/局部改 props/定稿、Proto-Gen+（FrameTree） |
| W0 | 文档锁定 | ✅ 已完成 | 差距分析、一期后续总计划、W1 切片规格 |
| W1 | Proto-Edit | ✅ 已完成 | 区块级结构重绘（`tree-patch`）、单步 Undo、画布 Dock 样式/结构双模式 |
| W2 | Proto-Ix-min | ✅ 已完成 | 原型交互字段（`navigate` / `setUiState` / `showToast`）、画布编辑/预览/重置 |
| W3 | Proto-Doc+Gaps | ✅ 已完成 | 定稿前检查（preflight）、DocAgent 流式出文档草稿 + 缺口检出、`doc_ready`、chat 卡片与 `make?tab=doc` |
| NP | 需求池闭环（最小闭环） | ✅ 已实现（待人工 Pass） | `/make` 需求池接真实 API、工作区知识库引用、需求/会话硬删；规格 `docs/superpowers/specs/2026-12-02-need-pool-closure-design.md`、计划 `docs/superpowers/plans/2026-12-02-need-pool-closure.md`；提交范围 `3e6022e..a30c219`；mock 种子需求仍标「演示」且不可删除，留待后续切片 |
| W4 | Ver + Share-pin | ⏳ 待开 | 版本快照、Diff 雏形、分享链接钉版本 |
| W5 | Trace-light | ⏳ 待开 | 选中元素查结论/条款、条款绑定 UI、恢复 orphan 硬门禁 |
| W6 | Proto-DS（可选） | ⏳ 待开 | 轻量 Design Token / 主题 |

---

## 2. 已完成功能大纲及细节

### 2.1 AI 网关与基础架构

- **统一出站 `AiGatewayAdapter`**（`api/app/agents/gateway.py`）
  - 支持 `stub` 与 OpenAI 兼容直连模式（`base_url` / `api_key` / `model` 走环境变量，Key 不入库不下发前端）。
  - 提供同步 `chat` 与流式 `chat_stream` 接口，以及健康检查/配置查询（`api/app/api/v1/ai.py`）。
- **Prompt 解耦**（`services/ai_engine/prompts/` + `api/app/agents/prompt_loader.py`）
  - 全部系统提示词独立存放在 YAML：`think_solo_turn.yaml`、`proto_generate.yaml`、`proto_patch.yaml`、`proto_tree_patch.yaml`、`doc_draft.yaml`、`doc_gaps.yaml`。
- **数据层**：PostgreSQL + SQLAlchemy + Alembic 迁移，前后端严格强类型契约（Pydantic + TypeScript strict）。

### 2.2 业务线、知识库与收集箱

- **业务线管理**（`api/app/api/v1/biz_lines.py`）：业务线维护与归属关联。
- **知识库**（`api/app/api/v1/library.py`、`web/src/app/(shell)/library/page.tsx`）：知识条目管理与按业务线检索，供 Think / 需求上下文引用。
- **收集箱 / 今日工作台 / 设置**（`web/src/app/(shell)/inbox/page.tsx`、`today/page.tsx`、`settings/page.tsx`）：页面骨架与基础交互已就位。

### 2.3 聊需求（Think）与结论沉淀（Decision）

- **对话线程**（`api/app/api/v1/threads.py`、`web/src/app/(shell)/think/`）
  - 支持创建线程、SSE 流式对话（`ThinkAgent`）、勾选要点（`picked`）。
  - 支持将线程结论挂载为需求（`POST /api/v1/threads/{id}/attach-need`），自动沉淀 `Decision`（`decided` / `rejected` / `pending` / `sources`）。
- **结论查询**（`api/app/api/v1/decisions.py`）：按需求读取关联的 Decision，供原型生成与文档生成复用。

### 2.4 需求工作区（Make / NeedChat）

- **需求管理**（`api/app/api/v1/needs.py`、`web/src/app/(shell)/make/`）
  - 需求列表与详情工作区，展示阶段状态（含 `doc_ready`）。
- **会话驱动流水线**（`api/app/api/v1/need_messages.py`、`api/app/services/need_messages.py`）
  - 支持聊天指令驱动：`gen_proto`（生成原型）、`finalize_proto`（定稿原型）、`gen_doc`（生成需求文档）。
  - 定稿失败时返回 system 提示消息并回滚，不抛 500；出文档失败时同样降级为 system 提示消息。
- **文档草稿卡片与文档 Tab**（W3.7 / W3.8）
  - 聊天内点击「出文档」走 SSE 流式渲染（`DocDraftCard`），逐字输出 markdown 草稿并在完成后展示中文标签的 gaps 列表。
  - `/make/{id}?tab=doc` 展示该需求最新一条 `role=doc` 草稿与真实 gaps；无草稿时显示空态 CTA。

### 2.5 原型画布（Proto）

- **原型生成与数据结构**（`api/app/api/v1/protos.py`、`api/app/services/proto_service.py`）
  - 基于 Decision 生成 `ProtoDocument`（JSONB），含 `pages`（支持 FrameTree 布局树）、`elements`、`layoutIntent`、`viewport`、`status`（`explore` / `final`）、`version`。
  - 支持 H5 与 Admin 两种布局意图，stub fixture 自带完整样例。
- **原型编辑（W1 Proto-Edit）**
  - **样式级修改**（`POST .../proto/patch`）：自然语言改元素 props。
  - **结构级重绘**（`POST .../proto/tree-patch`）：按 `focusNodeId` 替换子树并同步 `elementsDelta`，经白名单与 bind/pageId 校验，失败不落库。
  - **单步 Undo**（`POST .../proto/undo`）：基于 `previousSnapshot` 一键回退上一次 props 或 tree-patch 修改。
  - **画布 Dock**：显式切换「样式 | 结构」模式；`final` 状态下所有修改接口返回 `403 PROTO_FINAL`。
- **最小交互与预览（W2 Proto-Ix-min）**
  - 元素支持 `interactions[]` 白名单动作：`navigate`（跳页）、`setUiState`（切换页面状态）、`showToast`（轻提示）。
  - 画布工具栏支持「编辑 | 预览 | 重置」；预览态可点通主路径与异常态，并禁用编辑/AI Dock/手动切态。
- **定稿前检查与门禁（W3.1–W3.3）**
  - `GET /api/v1/needs/{need_id}/proto/preflight` 与 `POST .../proto/finalize` 共用纯函数 `run_preflight`。
  - 阻断规则（`error`）：`BIND_INVALID`（节点绑定元素不存在或跨页）、`NAV_TARGET_MISSING`（跳转目标页不存在）。
  - 提示规则（`warning`）：`TREE_MISSING`（声明 `layoutIntent` 但页缺 tree）、`ORPHAN_LOW`（存在未关联条款元素；**注**：2026-12-02 临时将原 ≥5 阻断的 `ORPHAN_THRESHOLD` 降级为 warning，待 Trace-light 具备条款绑定后再恢复硬拦）。
  - 画布顶部展示 `PreflightPanel`（含加载中/失败重试/阻断与提示列表）；API 模式下采用 fail-closed，存在阻断或检查失败时禁用「定稿」按钮。

### 2.6 文档草稿与缺口检出（W3.4–W3.6）

- **DocAgent**（`api/app/agents/doc_agent.py`）
  - 输入为 Decision 摘要 + `final` 状态的 `ProtoDocument`。
  - 正文经 `chat_stream` 生成中文 Markdown 草稿；缺口经 `chat` 生成 JSON，最多 2 次尝试（带纠正轮次），失败降级为 `GENERATION_FAILED`；无 Decision 时由代码层自动追加 `NO_DECISION_LINK`，且过滤模型伪造代码级枚举。
  - 锁定 Gap 枚举：`MISSING_ACCEPTANCE`（缺验收标准）、`UNCLEAR_SCOPE`（范围不清）、`NO_DECISION_LINK`（未关联决策结论）、`GENERATION_FAILED`（缺口分析降级）。
- **持久化与接口**
  - JSON 接口：`POST /api/v1/needs/{need_id}/doc/generate`；非 final 返回 `400 PROTO_NOT_FINAL`，生成失败返回 `502 DOC_GENERATION_FAILED`。
  - SSE 接口：`POST /api/v1/needs/{need_id}/doc/stream`，事件契约 `token` / `gaps` / `done` / `error`；预流检查失败直接返回 404/400。
  - 草稿以 `NeedMessage(role=doc, meta={"command":"gen_doc","gaps":[...],"version":N})` 落库，成功后置 `Need.doc_ready = True`（无新增表迁移）。

---

## 3. 后续需完成的功能计划

### 3.1 近期波次（一期后续收口）

1. **W4 — Ver + Share-pin（版本与分享钉版，F08 最小）**
   - 不可变版本快照（打版本 / 定稿快照）与历史版本列表回看。
   - 只读分享页（`/share/[id]`）绑定 `snapshotId`，作者继续编辑 `explore` 不影响评审者看到的钉住版本。
   - 结构化 Diff 雏形（页/元素级增删改对比）及从快照恢复为新 `explore`。
2. **W5 — Trace-light（双向追溯轻版，F07 切片）**
   - 画布选中元素反查关联的 Decision 条目 / 文档条款摘要。
   - 提供元素绑定/编辑 `docClauseId` 的交互能力（及生成阶段可选条款关联）。
   - 恢复 `ORPHAN_THRESHOLD` 定稿硬门禁或按产品规则收紧。
3. **W6 — Proto-DS（可选）**
   - 轻量 Design Token / 主题切换，统一原型组件视觉规范。

### 3.2 中远期规划（一期后）

- **收集箱与飞书侧入口**：线索录入、自动打标、去重、飞书机器人/群消息接入收集箱。
- **Think 多模型与高级模式**：多模型对比、辩论模式、专家团模式。
- **需求文档增强与交付包（Package）**：Markdown 富文本渲染/在线编辑、交付包打包导出与只读分享。
- **密级、合规、评审与迭代跟踪**：业务线密级控制、合规审计 Agent、评审流、研发迭代跟踪。
- **工程与平台演进**：接入自建 LiteLLM Proxy（仅改 `AiGatewayAdapter` 配置）；评估 F01 Project / F03 需求-原型多对多模型波。

---

## 4. 待优化的功能点与已知技术债

### 4.1 产品与交互体验

1. **流式出文档缺少用户指令气泡**：目前走 SSE `/doc/stream` 只持久化 `role=doc` 消息，聊天记录里不会出现「出文档」的用户气泡（与非流式 NeedChat 体验略有差异）。
2. **文档草稿展示为纯文本**：`DocDraftCard` 与 `make?tab=doc` 当前以 `whitespace-pre-wrap` 展示 Markdown 原文，后续可接入安全的 Markdown 渲染器（如 `react-markdown`）并显示草稿版本号。
3. **API 工作区其他 Tab 尚未接入**：`/make/{id}` 对真实需求目前仅接通了 `?tab=doc`，其余 Tab（如 `decision` / `ui`）仍回退展示聊天区。
4. **NeedChat 定稿阻断提示文案**：当前文案「存在 N 个阻断问题」统计的是 issue 条数，可优化为直接列出具体阻断原因摘要。
5. **客户端断连后的服务端生成**：SSE 流中若客户端在最后一个 token 后断开，后端 `gaps` 计算与落库仍会继续完成；需确认是保留「断连仍落库防丢失」还是改为「断连即取消」。

### 4.2 后端与 AI 稳定性

1. **真实网关环境下既有测试不稳定**：`api/tests/test_need_messages.py::test_client_command_proto` 等 9 个用例在加载本地真实 `.env` 时会触发真实网关请求导致 403/失败；需在测试 fixture 中统一隔离环境变量（默认强制 `PM_AI_GATEWAY_MODE=stub`）。
2. **原型生成暂不产出 `docClauseId`**：`proto_generate.yaml` 未要求模型关联条款，导致真实生成稿全员 orphan，只能临时降级 preflight 规则（待 W5 解决）。

### 4.3 前端工程与性能

1. **`canvas-workspace.tsx` 接近 500 行上限**：当前 498 行，在 W4/W5 新增功能前需先拆分工具栏、状态管理或面板子组件，避免触碰单文件 ≤500 行红线。
2. **Preflight 冗余请求**：当前每次原型 PATCH 后都会触发防抖重查，可按字段变化按需触发（例如仅修改无关 props 时跳过重查）。
3. **既有 Lint 警告**：`web/src/components/think/aside-panel.tsx` 存在 1 条未使用的 `_retrieveQuery` 警告，可顺手清理。
4. **Vitest 路径别名配置**：`web` 目录目前缺少 `vitest.config.ts`，导致测试文件无法使用 `@/` 别名、只能写相对路径。
