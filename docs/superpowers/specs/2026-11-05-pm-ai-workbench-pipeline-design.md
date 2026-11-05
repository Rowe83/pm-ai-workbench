# PM AI 工作台 — 对话流水线设计规格

- **状态**：Draft（待人工确认后改 Approved）
- **日期**：2026-11-05
- **需求来源**：[`../../pm-ai-workbench/pm-ai-workbench-requirements.md`](../../pm-ai-workbench/pm-ai-workbench-requirements.md)、[`../../需求设计.md`](../../需求设计.md)
- **交互原型**：[`../../prototype-workbuddy/`](../../prototype-workbuddy/)
- **实现计划**：[`../plans/2026-11-05-pm-ai-workbench-p0-pipeline.md`](../plans/2026-11-05-pm-ai-workbench-p0-pipeline.md)
- **原型画布详设**：[`2026-11-05-proto-canvas-design.md`](./2026-11-05-proto-canvas-design.md)
- **知识库详设**：[`2026-11-05-knowledge-library-design.md`](./2026-11-05-knowledge-library-design.md)
- **范围**：P0 主闭环竖切（方案 A）；全量产品见 `需求设计.md`
- **废止**：[`2026-10-29-pm-ai-workbench-p0-design.md`](./2026-10-29-pm-ai-workbench-p0-design.md)（引导式 Spec + 双栏 HTML）

---

## 1. 目标与非目标

### 1.1 目标（P0）

1. 工作台按确认原型还原主导航与主路径信息架构。
2. **单模型**聊需求 → 结论增量 → 挂到需求；结论全量长在需求上。
3. 需求工作区为唯一主页：会话驱动「生成原型 / 改原型 / 出文档」。
4. 原型以 **Proto DSL** 为源头；探索稿 / 定稿分界；定稿后生成文档并检出缺口。
5. 交付包打包 + 免登录分享只读页。
6. 收集箱轻量入线；知识库按业务线可检索引用。
7. 全部模型调用经 `AiGatewayAdapter`；长文本 SSE。

### 1.2 非目标（P0）

- 多模型 / 辩论 / 专家团、影响面检查生产级
- 完整画布（L2/L3 保真、四态完备、分支试稿、手绘转正、Quant-UX）
- 蓝湖真实 OAuth / 埋点标在真实 UI
- 飞书真实连接器、MCP 对外、流程图 / 思维导图完整插件
- Jira / ONES / 日历邀约、完整合规检查单引擎与审计导出
- 用 GrapesJS / OpenUI / 裸模型 HTML 作为原型主引擎
- 「引导式 RequirementSpec 完备度门禁 → 左右分栏 HTML」旧路径（已废止）

### 1.3 执行策略

- **UI 已确认**：对照 `docs/prototype-workbuddy`，用 Next.js + Tailwind + shadcn 实现，不嵌入原型静态站。
- **P0 实现顺序（优先）**：
  1. 工作台全路由 UI（Mock 可交互走查）
  2. 知识库完整功能（详设 P0 列 · 前后端）
  3. 其余流水线 API / Agent 接线打通主闭环
- 微任务人工门禁；每项完成后停下等人审。
- Proto DSL + 文档生成器为可演进实现；皮肤与画布能力可在 P0.5 增强而不推翻领域模型。

---

## 2. 技术选型（已锁定）

| 层 | 选型 | 说明 |
|----|------|------|
| 前端 | Next.js App Router + Tailwind + shadcn/ui | 路由对齐 §3；组件按目录拆分 &lt;500 行 |
| 后端 | FastAPI 模块化单体 + LangGraph | 流水线节点编排；Pydantic Schema |
| 数据 | PostgreSQL + Redis + S3 兼容存储 | 元数据 / 会话缓存 / 附件与导出物 |
| 向量 | pgvector 后挂 | P0 可用关键词 + 元数据检索 |
| AI | `AiGatewayAdapter` | 前期本地 OpenAI 兼容 env；后续 LiteLLM；支持 `stub` |
| 原型 | Proto DSL（JSON）+ 简化画布渲染 | 非 Jinja 双栏 HTML 主路径 |
| 文档 | 结构化 Doc（章节 / 条款 / gaps）+ SSE | 可由 MD/HTML 视图渲染 |
| 流式 | SSE | 对话、文档、原型说明 |

**模型出站约定**：

1. Agent / Service **只**调用 `AiGatewayAdapter`。
2. 前期：`AI_BASE_URL` / `AI_API_KEY` / `AI_MODEL`（及 `AI_MODE=stub|live`）。
3. 后续：仅改 Adapter 指向 LiteLLM Proxy。
4. Prompt 一律 `services/ai_engine/prompts/`。
5. Key 不入库、不下发前端。

---

## 3. 前端信息架构

```text
web/src/app/
  (shell)/today/page.tsx
  (shell)/think/page.tsx
  (shell)/think/[id]/page.tsx
  (shell)/make/page.tsx
  (shell)/make/[id]/page.tsx          # 工作区；?tab=...
  (shell)/inbox/page.tsx
  (shell)/library/page.tsx
  (shell)/settings/page.tsx
  design/[id]/page.tsx               # 画布可全宽
  share/[id]/page.tsx                # 可无登录壳
```

组件目录建议：`components/shell/`、`think/`、`need-workspace/`、`proto-canvas/`、`inbox/`、`library/`、`share/`。

全局：⌘K 搜索骨架、Sheet、Toast、（P0.5）飞书 FAB。

---

## 4. 架构

```text
┌─────────────────────────────────────────────────────────────┐
│  Next.js Workbench                                          │
│  Today · Think(solo) · Need Workspace · Canvas · Share      │
│  Inbox · Library · Settings                                 │
└────────────────────────────┬────────────────────────────────┘
                             │ HTTPS / JSON / SSE
┌────────────────────────────▼────────────────────────────────┐
│  FastAPI Modular Monolith                                   │
│  ├─ api          REST + SSE                                 │
│  ├─ domain       Need / Thread / Decision / Proto / Doc / … │
│  ├─ agents       Think · Proto · Doc · (Impact P0.5)        │
│  │                 via LangGraph where multi-step           │
│  ├─ knowledge    BizKB retrieve                             │
│  ├─ package      pack + share token                         │
│  └─ gateway      AiGatewayAdapter                           │
└──────────┬──────────────────────────────┬───────────────────┘
     PostgreSQL + Redis + S3        OpenAI-compatible / stub
```

---

## 5. 领域模型

### 5.1 实体关系

```text
InboxItem ──转──► Thread ──挂──► Need
                     │              ├── Decision
                     ▼              ├── NeedChat (msgs + cards)
                Decision delta      ├── Proto + Change[]
                                    ├── Doc (clauses, gaps)
                                    └── Package + ShareLink
LibraryItem ∈ BizKB ◄──引用── Thread / Decision / Doc
```

### 5.2 Need 状态字段

| 字段 | 类型 | 说明 |
|------|------|------|
| `id` | UUID | |
| `name` | str | |
| `biz_line_id` | FK | 所属业务线 |
| `thread_id` | FK? | 来源对话 |
| `owner_id` | FK | |
| `proto_ready` | bool | 已有探索稿 |
| `proto_final` | bool | 已定稿 |
| `doc_ready` | bool | 文档就绪 |
| `pkg_ready` | bool | 已打包 |
| `ui_link` | str? | 蓝湖等（P0 可空） |
| `tracking_ready` | bool | P0 可恒 false / stub |
| `archived` | bool | 归档只读 |
| `stage` | computed | 由上列与是否有 Decision 推导，对齐 `DB.STAGES` |

**下一步 `next_action`**（服务端计算，禁止前端写死文案）：

```text
无 Decision → 聊出结论
!proto_ready → 生成原型
!proto_final → 定稿
无 ui_link → 关联 UI 定稿（P0 可跳过或手动填链接）
!doc_ready → 生成需求文档
!tracking_ready → 生成埋点（P0 可跳过）
!pkg_ready → 打包交付
else → 已交付
```

P0 产品配置：`skip_ui_link=true`、`skip_tracking=true`，使主闭环不卡在蓝湖 / 埋点。

### 5.3 Decision

```text
Decision
  need_id, thread_id?, version
  decided[]: { id, text, rationale?, source? }
  rejected[]: { id, text, reason? }
  pending[]:  { id, text, owner?, due? }
  sources[]:  { library_item_id?, title, level }
```

结论增量卡（NeedChat `delta`）：`proposed` → PM `accept` / `reject` 后写入正式 Decision。

### 5.4 Proto DSL 与画布

**权威详设**：[`2026-11-05-proto-canvas-design.md`](./2026-11-05-proto-canvas-design.md)（布局、四态、保真度、AI patch、缺口、分支/手绘分期、完整 DSL、API、组件拆分）。

**P0 最小摘要**：

```text
ProtoDocument
  need_id, version, status: explore | final
  viewport: { w: 375, h: 812 }
  pages[]: { id, name, order, tree?: FrameNode }   # 白名单组件树
  elements[]: {
    id, page_id, name, role,
    doc_clause_id: string | null,   # null = orphan（红点）
    decide_status: ok | pending | conflict,
    note?, props: ElementProps      # text/color/radius/…
  }
```

- 渲染：**Proto DSL + React 声明式渲染**（禁止 GrapesJS / 裸模型 HTML 主引擎）。
- 定稿：`status=final` 且 `need.proto_final=true`；探索稿禁止 `package.create`。
- 画布路由：`/design/[needId]`；无原型空态回会话「生成原型」。
- P0 必做：页/元素清单、L1/L2、四态、来源/对照/属性、AI 改元素、缺口与变更、定稿。
- P0.5：分支试稿、手绘转正、L3 可交互、Quant-UX、设计系统同步。

### 5.5 Doc

```text
Doc
  need_id, version
  chapters[]: { id, title, clauses[]: { id, text, source_refs[], gap?: bool } }
  gaps[]: { id, kind: orphan_element | pending_decision | ..., severity: red|yellow, ref }
```

默认六章：背景与目标、用户场景、功能规则、状态与边界、埋点、本期不做。

### 5.6 NeedChat 消息类型

`system` | `user` | `assistant` | `delta` | `proto` | `doc`

### 5.7 其它

- **Thread**：`mode=solo`（P0）；`picked[]`；消息流；可选 `need_id`。
- **Change**：`text, kind, scope, by, at`；改原型 / 留言转变更写入。
- **InboxItem**：`title, source, tags[], rice?, thread_id?`。
- **LibraryItem**：`biz_line_id | public, type, title, src, level, snippet, stale?`。
- **Package**：清单项 + `issues[]`（含阻断）；**ShareLink**：token、只读、评论。

---

## 6. 流水线与 Agent

### 6.1 ThinkAgent（solo）

```text
turn(thread_id, user_message, retrieval_chunks)
  → assistant_text (SSE) + optional DecisionDeltaProposal

name_thread(first_user_message) → title
```

挂需求：`create_need_from_thread(thread_id, picked_ids? | whole=true)` → Need + 系统消息 + Decision 初稿（待确认增量）。

### 6.2 ProtoAgent

```text
generate(need_id)  # 要求已有 Decision
  → Proto(status=explore) + NeedChat proto card

patch(need_id, natural_language, focus_element_id?)
  → Proto patch + Change[]

finalize(need_id) → Proto.status=final
```

### 6.3 DocAgent

```text
generate(need_id)  # 要求 proto_final
  → Doc + gaps[] + SSE

fix_clause(need_id, clause_id | gap_id) → patch
```

### 6.4 PackageService（非 LLM 为主）

```text
create(need_id)
  assert proto_final && doc_ready
  if any gap.severity==red → 403 或返回 block issues（产品选「阻断」）
  → Package snapshot + ShareLink
```

### 6.5 LangGraph

P0 可用简单节点图：`retrieve → generate → validate_schema`；复杂圆桌留 P0.5。

---

## 7. API 契约（P0 摘要）

前缀 `/api/v1`。鉴权：P0 可用开发态用户头 / 简单 session；分享页用 token。

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/me` | 当前用户 |
| GET/POST | `/inbox` | 列表 / 录入 |
| PATCH | `/inbox/{id}` | 打标等 |
| POST | `/inbox/{id}/to-think` | 去聊需求 |
| GET/POST | `/threads` | 列表 / 新建 |
| GET | `/threads/{id}` | 详情 |
| POST | `/threads/{id}/messages` | SSE 回复 |
| POST | `/threads/{id}/attach-need` | 挂新/已有需求 |
| GET/POST | `/needs` | 池 |
| GET | `/needs/{id}` | 含 stage、next_action |
| GET/POST | `/needs/{id}/messages` | 工作区会话；命令可走同一通道 |
| GET/PATCH | `/needs/{id}/decision` | 结论；accept delta |
| POST | `/needs/{id}/proto/generate` | 生成探索稿 |
| GET/PATCH | `/needs/{id}/proto` | DSL |
| POST | `/needs/{id}/proto/finalize` | 定稿 |
| POST | `/needs/{id}/doc/generate` | SSE |
| GET | `/needs/{id}/doc` | 文档 |
| POST | `/needs/{id}/package` | 打包 |
| GET | `/share/{token}` | 只读包 |
| POST | `/share/{token}/comments` | 留言 |
| GET | `/library` | 按 biz 过滤 |
| GET | `/biz-lines` | 配置列表 |
| GET | `/search` | 骨架：need/thread/library |

错误：`4xx` 带 `code`（如 `PROTO_NOT_FINAL`、`GAP_BLOCK`、`NO_DECISION`）。

---

## 8. 知识库与检索

**权威详设**：[`2026-11-05-knowledge-library-design.md`](./2026-11-05-knowledge-library-design.md)（一业务线一库、公共库、条目/引用/stale、鉴权、API、P0/P0.5）。

**P0 摘要**：

```text
组织：BizLine 库 + 公共（design 设计系统 / need 历史需求投影）
effectiveCorpus(need) =
  published where (public) OR (biz_line_id == need.biz_line_id)
  ∪ 同业务线已归档 Need 投影
assert hits ⊆ effectiveCorpus；禁止跨库静默召回
log RetrievalLog(...)
```

- UI：`/library` 左导航 + 类型筛 + 搜索；密级 Chip；上传/手建；引用与 stale；飞书状态 stub。
- **P0 次序 2 完整交付**知识库详设 P0 列（见实现计划 Wave K）；向量 / 真飞书 / L3 强制路由仍 P0.5。
- 无业务线的需求：禁止检索驱动生成（`NO_BIZ_LINE`）。
- 密级 P0 展示；L3 云端默认 warn（可配 deny）；强制私有路由 P0.5。
- 检索 P0：关键词；向量后挂。

---

## 9. 前端主路径行为

1. **首页**：`continueList` 来自 needs + `next_action`；`todo` 来自 inbox 计数、待确认结论、连接器状态（可 stub）。
2. **聊需求**：时间分组列表；solo 对话；右侧抽屉结论摘要 / 来源；底部已挑点 → 生成需求。
3. **需求工作区**：历史轨 | 消息流 + 命令条 | 产物栏；命令：`生成原型` / `改原型` / `出文档`。
4. **画布**：页列表 + 元素清单；orphan 红点；定稿按钮；回会话。
5. **分享**：Mock 交互示意 + 结论摘要 + 文档对照 + 留言。

空态必须给下一步（如无原型引导回会话说「生成原型」）。

---

## 10. 数据表（逻辑）

`users`, `biz_lines`, `inbox_items`, `threads`, `thread_messages`, `needs`, `decisions`, `need_messages`, `protos`, `changes`, `docs`, `packages`, `share_links`, `share_comments`, `library_items`, `retrieval_logs`, `audit_events`（可合并精简，但概念保留）。

---

## 11. 安全

1. Adapter 出站；stub 模式 CI。
2. 分享 token 熵足够；只读 API 与写接口分离。
3. HTML/MD 渲染消毒。
4. 归档 Need：写接口 403；允许「复制为模板」建新 Need（P0 可后置，先只读）。

---

## 12. 测试与验收

| 层级 | 内容 |
|------|------|
| 单元 | `next_action`、stage 推导、gap 聚合、检索过滤 |
| API | 主闭环一条龙 pytest；探索稿打包 403；双 Need 状态隔离 |
| 前端 | 关键页冒烟（手工或 Playwright 最小集） |
| AI | stub 固定 JSON；live 可选 |

对齐需求文档 §9 七条验收。

---

## 13. 与旧方案对照

| 旧（2026-10-29） | 新（本规格） |
|------------------|--------------|
| RequirementSpec 完备度门禁 | Decision + Proto 定稿门禁 |
| DaisyUI 模板双栏 HTML | Proto DSL + Doc + Package |
| 业务线条标签多选 | 业务线知识库 + Need.biz_line |
| GuideAgent 向导 | ThinkAgent + NeedChat 命令 |
| API-First 停 UI | UI 与 API 同步竖切 |
| 合规检查单合并定稿 | P0 缺口阻断；完整合规 P0.5/P1 |

---

## 14. 开放配置（已拍板默认）

| 项 | P0 默认 |
|----|---------|
| `skip_ui_link` | true（不阻断打包） |
| `skip_tracking` | true |
| 红级 gap 打包策略 | **阻断**（HTTP 403 + issues） |
| Think 模式 | 仅 `solo` |
| 检索 | 关键词 + 元数据；向量后挂 |

---

## 15. 文档维护

- 产品交互变更以 [`docs/需求设计.md`](../../需求设计.md) + 原型为准，再回写本规格。
- 实现以本规格 + 实现计划为准；冲突时先改规格再写代码。
