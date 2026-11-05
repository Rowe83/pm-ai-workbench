# PM AI 工作台 — P0 设计规格（已废止）

> **SUPERSEDED（2026-11-05）**  
> 本文件对应旧方案「引导式 RequirementSpec + 左右分栏 HTML」，已被对话流水线方案取代。  
> **现行设计**：[`2026-11-05-pm-ai-workbench-pipeline-design.md`](./2026-11-05-pm-ai-workbench-pipeline-design.md)  
> **现行计划**：[`../plans/2026-11-05-pm-ai-workbench-p0-pipeline.md`](../plans/2026-11-05-pm-ai-workbench-p0-pipeline.md)  
> **请勿按本文实现新功能。**

- **状态**：Superseded
- **日期**：2026-10-29
- **需求来源**：[`../../pm-ai-workbench/pm-ai-workbench-requirements.md`](../../pm-ai-workbench/pm-ai-workbench-requirements.md)（该文档已改版）
- **实现计划**：[`../plans/2026-10-29-pm-ai-workbench-p0.md`](../plans/2026-10-29-pm-ai-workbench-p0.md)（已废止）
- **范围**：P0（标签化业务线条、轻量需求池、引导式需求分析与 PRD、中保真原型、左右分栏 HTML、合规预检、知识库）

---

## 1. 目标与非目标

### 1.1 目标

在统一工作台内完成：

1. 业务线条以 **标签** 管理：知识必打标签（或公共）；需求可多选；检索严格按所选标签过滤。
2. 轻量需求池管理需求生命周期至定稿。
3. **引导式**完善 `RequirementSpec`（一句话 / 上传初稿 / 细述 → 向导 + 对话；不确定或多方案须用户确认）。
4. 完备度门禁通过后，用开源 UI 套件 **模板渲染** 中保真原型（带 `REQ-xxx` 标注），并组装 **左原型 + 右需求** 单份 PRD HTML。
5. 定稿前按所选标签检查单 **合并** 合规预检；阻断级未清除不可定稿。

### 1.2 非目标（P0 不做）

- 需求洞察收件箱与采集智能体（P1）
- 评审助理、ONES 回流、周报、驾驶舱、查重影响面（P2+）
- 单独导出「需求分析报告」HTML
- GrapesJS / OpenUI 等第三方可视化或 Generative UI 作为原型主引擎
- 在线批注/评论协作、HTML 内再次调用 AI
- 高保真视觉还原、真实后端表单提交
- P0 启动即微服务拆分、完整向量运维台
- 监管口径终审类正式合规审批流
- 「当前业务线条」强制切换上下文

### 1.3 执行策略（API-First）

产品工作台原型与 UI 尚未定稿。P0 近期采用 **API 竖切到定稿**：优先交付后端与 HTTP 契约，用 `pytest` + API 调用验收主路径；工作台页面暂停，待 UI 确认后再开。

- **本期做**：脚手架、BizLine、需求池、知识库检索、RequirementSpec / 完备度、Guide / Compliance、PrototypeModel、双栏 HTML 生成/预览/导出、Finalize 门禁。
- **本期不做**：Next.js 工作台页面与浏览器 E2E（恢复条件见 §15）。
- Jinja + DaisyUI/Tailwind 双栏 HTML 是 **默认可替换实现**，用于验证契约；模板皮肤可在 UI 定稿后整体替换，无需推翻领域模型。
- 业务规则、数据模型、Agent 行为以本文为准；实现顺序与微任务见实现计划。

---

## 2. 技术选型（已锁定）

| 层 | 选型 | 说明 |
|----|------|------|
| 前端 | Next.js + Tailwind CSS + shadcn/ui | 工作台；引导工作区；双栏预览（UI 待定期间暂停页面实现） |
| 后端 | Python + FastAPI **模块化单体** | `api` / `agents` / `knowledge` / `compliance` / `render` |
| 数据 | PostgreSQL + 对象/本地文件存储 | 元数据、Spec 版本、HTML 快照、附件 |
| AI | `AiGatewayAdapter`（前期本地直连）→ 后续 **LiteLLM Proxy** | 业务侧只走 Adapter；前期本地配置 OpenAI 兼容端点；LiteLLM 后置 |
| 原型 UI | DaisyUI + Tailwind（受信模板） | 中保真；非 GrapesJS/OpenUI |
| 向量 | 后挂（L4） | 不阻塞 P0 主路径验收 |

**模型出站约定**：

1. Guide / Compliance 等业务代码 **只** 调用 `AiGatewayAdapter`，禁止在 Agent/Service 内散落厂商 SDK 或硬编码 URL/Key。
2. **前期**：本地环境变量直接配置 OpenAI 兼容的 `base_url` / `api_key` / `model`（如 Deepseek 官方或其它兼容端点）；支持 `stub` 模式供 CI。
3. **后续**：再接入自建 LiteLLM Proxy；届时仅改 Adapter 的 `base_url`（及鉴权），智能体代码不变。
4. Prompt 存放 `services/ai_engine/prompts/`，禁止硬编码在业务逻辑中。
5. Key 仅出现在本地 env / 密钥管理，禁止入库、禁止下发前端。

---

## 3. 架构

```text
┌──────────────────────────────────────────────────────────┐
│  Next.js Workbench                                       │
│  Tag Filter · Requirement Pool · Guided Workspace        │
│  (入口 / 向导 / 对话侧栏 / 完备度) · Compliance · Knowledge │
│  Dual-pane PRD Preview / Export                          │
└────────────────────────────┬─────────────────────────────┘
                             │ HTTPS / JSON / SSE(可选流式文案)
┌────────────────────────────▼─────────────────────────────┐
│  FastAPI Modular Monolith                                │
│  ├─ api           REST / auth / tag context              │
│  ├─ agents        GuideAgent / ComplianceAgent           │
│  ├─ knowledge     spaces, docs, tag-filtered retrieve    │
│  ├─ compliance    checklists, multi-tag merge runs       │
│  └─ render        Spec → PrototypeModel → dual-pane HTML │
└──────────────┬─────────────────────────────┬─────────────┘
               │                             │
        PostgreSQL + Files            AiGatewayAdapter
                                         │
                         前期：本地 OpenAI 兼容端点（env）
                         后续：LiteLLM Proxy（可替换）
```

---

## 4. 标签模型与检索 / 合规

### 4.1 规则

| 资源 | 方式 |
|------|------|
| `BizLine` | 配置化标签字典：`code`, `name`, `status` |
| KnowledgeDoc | **至少 1 个业务标签**，或归入 `scope=public` |
| ComplianceChecklist | 按标签；可另有 `public` 检查单 |
| Requirement | `bizLineTagIds[]`（0..N；启动引导/检索前建议 ≥1） |
| User | `UserBizLine` 表示可访问标签；UI 用 Tag Filter，无强制「当前线条」 |

### 4.1.1 正式标签名单（P0 种子）

| code | name |
|------|------|
| `intensive` | 集约化 |
| `value_added` | 增值产品 |
| `service_system` | 服务体系（精准服务） |
| `marketing` | 营销获客 |
| `financial_product` | 金融产品 |
| `fund_advisory` | 基金投顾业务 |
| `advisory_team` | 投顾团队管理 |
| `credit_trading` | 信用交易业务 |

演示/单测可用其中任意 ≥2 条（建议 `financial_product` + `fund_advisory`）验证多标签检索与合规合并；种子数据须包含上表全部 8 条。

### 4.2 检索语料

```text
selectedTags = requirement.bizLineTagIds
effectiveCorpus = published docs where
  (scope == public) OR (doc.tagIds ∩ selectedTags ≠ ∅)
assert every retrieval hit ∈ effectiveCorpus
log RetrievalLog(requirementId, query, selectedTags, hitDocIds)
```

- 需求无标签：禁止检索驱动的生成，提示先选标签。
- 标签变更：清空本需求未提交检索缓存；下次生成按新标签重检索。

### 4.3 合规合并

```text
checklists = Checklist(tag) for tag in selectedTags
             ∪ Checklist(public) if exists
run each → merge by clauseId (最高严重级获胜)
any unresolved level=block → 禁止 finalized
```

每条结果保留来源标签，便于审计。

---

## 5. P0 模块

| 模块 | 职责 |
|------|------|
| 标签筛选 | 池/知识/工作区按标签过滤；授权校验 |
| 轻量需求池 | CRUD、多标签、状态机、进入引导工作区 |
| 引导工作区 | 入口、向导、对话侧栏、确认卡、完备度 |
| 渲染与导出 | PrototypeModel、中保真原型、双栏 HTML 预览/定稿快照 |
| 合规预检 | 多检查单合并、展示风险、卡定稿 |
| 知识库 | 空间、打标、待审/已发布、供检索 |

---

## 6. 需求状态机

```text
draft
  → guiding              # 引导完善 RequirementSpec
  → prototype_ready      # 完备度门禁通过
  → prd_preview          # 已生成双栏 HTML 预览
  → compliance_pending
  → finalized

规则：
- 未定稿可回退
- finalized 仅允许「开修订版」→ 新 DocumentVersion，回到 draft 或 guiding
- 存在未处理 level=block → 禁止 finalized
- 状态变更不调用 ONES（P2+）
```

---

## 7. 主流程

```text
1. 新建需求（title, summary, bizLineTagIds[], 可选附件）
2. 入口：一句话 / 上传初稿 / 细述 → GuideAgent.bootstrap → Spec 初稿
3. 向导补齐 + 对话 turn；openQuestions 须用户确认
4. readyForPrototype == true
5. render：Spec → PrototypeModel → 中保真原型（REQ 标注）→ 双栏 HTML 预览
6. 按标签合并合规预检；处理阻断
7. PM 定稿：htmlSnapshot 固化 → status=finalized → 可下载同一份 HTML
```

---

## 8. RequirementSpec 与引导

### 8.1 结构（逻辑）

```text
RequirementSpec
  meta: title, summary, bizLineTagIds[], inputs[]
  sections[]: id, title, status(empty|draft|confirmed|na), fields[]
  requirements[]: id(REQ-xxx), sectionId, statement, priority?
  openQuestions[]: id, prompt, options[]?, selectedOptionId?, status(pending|resolved)
  completeness: { readyForPrototype: bool, blockers[] }
```

P0 默认章节（文案可配置）：背景与目标、用户与场景、范围（含非目标）、主流程、功能规则、数据与权限、非功能、验收要点。字段可标 **N/A（本迭代不适用）**。

### 8.2 混合交互

| 阶段 | 行为 |
|------|------|
| 入口 | 文本或附件抽取 → `bootstrap` |
| 向导 | 按 section 展示完备度；可手改；可 `suggest` 补全 |
| 对话侧栏 | `turn` 针对字段/章节打补丁 |
| 确认卡 | `openQuestions` pending 时阻塞进原型 |

### 8.3 完备度门禁

```text
readyForPrototype iff
  every required section/field is confirmed OR na
  AND no openQuestions with status=pending
```

「生成原型」在未就绪时禁用，并列出 `blockers[]`。

### 8.4 GuideAgent 契约

```text
bootstrap(in: text|fileExtract, tags, retrievalChunks)
  → RequirementSpec + openQuestions?

turn(in: spec, userMessage, focusField?, retrievalChunks)
  → patch(spec) + openQuestions?

suggest(in: spec, sectionId)
  → field drafts
```

- 结构化输出：Pydantic Schema；失败 Self-Correction 一次，再降级手填。
- 禁止：未过门禁出原型；跨未选标签检索；自行定稿。

---

## 9. 原型渲染与双栏 HTML

### 9.1 双轨存储

| 字段 | 用途 |
|------|------|
| `DocumentVersion.source` | `RequirementSpec` JSON；可多轮修订 |
| `DocumentVersion.htmlSnapshot` | 定稿（或预览）双栏 HTML |
| `DocumentVersion.type` | P0 固定 `prd_bundle` |

### 9.2 渲染管线

1. LLM **不直接**产出带任意脚本的完整工程 HTML。
2. `Spec → PrototypeModel`（页面/控件树，`reqIds[]`）；Schema 校验；可选 LLM 仅补全页面拆分。
3. 受信模板（DaisyUI + Tailwind）渲染中保真可点击原型。
4. 与右侧需求文档组装为单文件双栏 HTML（P0 优先 CSS/JS 内联受信资源）。
5. 导出前消毒：去除内联事件处理器与外部脚本；交互仅用打包静态 JS。

### 9.3 中保真基线

- 多页导航（侧栏/顶栏，`data-page` 或锚点）
- 按钮、表单、列表、简单弹窗（展示态，无真实后端）
- 统一组件密度，不追求品牌视觉

### 9.4 REQ 标注联动

```text
左：徽章 REQ-xxx；data-req-id="REQ-xxx"
右：条目 id="REQ-xxx"
点击左 → 右滚动高亮；点击右 → 左切页并高亮控件
未映射 REQ：右侧仍展示；P0 默认警告不阻断定稿，UI 提示 unmappedReqIds
```

### 9.5 双栏布局

```text
┌────────────────────┬────────────────────┐
│  Prototype pane    │  Requirements pane │
└────────────────────┴────────────────────┘
+ 顶栏：标题、标签、版本、打印
```

### 9.6 重生成

Spec 变更后可重生成预览（旧预览标过期）。`finalized` 不可原地覆盖；开修订版 → 新 `DocumentVersion`。

---

## 10. 数据模型（逻辑）

```text
BizLine              id, code, name, status
UserBizLine          userId, bizLineId, role(viewer|editor|admin)

Requirement          id, bizLineTagIds[], title, summary, status,
                     createdBy, timestamps
DocumentVersion      id, requirementId, type(prd_bundle),
                     source(RequirementSpec), htmlSnapshot,
                     version, status(draft|preview|confirmed)

ComplianceChecklist  id, bizLineId | null(public), items[]
ComplianceRun        id, requirementId, checklistIds[], resultItems[], createdAt
  resultItem: clauseId, level(block|warn|info), message, suggestion, sourceTagId?

KnowledgeSpace       id, scope(bizLineTagged|public), name
KnowledgeDoc         id, spaceId, title, bizLineTagIds[], status(pending|published),
                     content|fileMeta, updatedAt
RetrievalLog         id, requirementId, query, selectedTagIds[], hitDocIds[], createdAt

AuditLog             actor, action, resourceType, resourceId, payload, createdAt
```

---

## 11. AI 分层

| 层 | 内容 | P0 |
|----|------|-----|
| L1 | 知识组织与发布、打标 | 必做 |
| L2 | 关键词 + 元数据检索 + 标签过滤 + RetrievalLog | 必做 |
| L3 | Guide / Compliance via AiGatewayAdapter（前期本地直连，后续 LiteLLM） | 必做（不可用时可降级提示） |
| L4 | 向量 RAG | 不阻塞主验收 |

**ComplianceAgent**

- In: Spec 或抽取文本, checklists[]
- Out: ComplianceResultItem[]
- Side effects: 写 ComplianceRun；不改 finalized

禁止：智能体直连飞书/ONES；跨未选标签检索；自行定稿。

---

## 12. API 边界（逻辑）

```text
GET/POST  /biz-lines                      # 标签字典
GET       /me/accessible-tags
CRUD      /requirements                   # 含 bizLineTagIds[]
POST      /requirements/{id}/guide/bootstrap
POST      /requirements/{id}/guide/turn
POST      /requirements/{id}/guide/suggest
GET       /requirements/{id}/spec
PATCH     /requirements/{id}/spec         # 手改字段 / 确认问题 / N/A
POST      /requirements/{id}/prototype/generate
GET       /requirements/{id}/prd/preview
POST      /requirements/{id}/compliance/run
POST      /requirements/{id}/finalize
GET       /requirements/{id}/export.html

CRUD      /knowledge/spaces|docs
POST      /knowledge/retrieve             # 服务端强制标签过滤
```

长文本补全可用 SSE；结构化 Spec 补丁以 JSON 响应为主。

---

## 13. 安全

1. 模型调用统一经 `AiGatewayAdapter`；前期本地直连 OpenAI 兼容端点，后续切 LiteLLM；禁止前端持有 Key，禁止业务模块散落直连 SDK。
2. 草稿人工确认；block 未清零不可 finalize。
3. 检索强制按需求所选标签（∪ 公共）过滤；集成测试覆盖串料用例。
4. HTML 消毒 + 受信静态交互脚本。
5. 入库/送模前基础 PII 规则扫描（命中待审或打码）。
6. 生成、检索、合规、定稿、导出写 AuditLog。

---

## 14. 错误降级

| 场景 | 行为 |
|------|------|
| 模型端点超时/限流 | 有限重试 → 提示稍后；已写 Spec 不回滚 |
| JSON Schema 失败 | Self-Correction 一次 → 保留上一版，标手填 |
| 附件解析失败 | 可改纯文本继续；记失败原因 |
| 检索无命中 | 可继续引导；空命中写 RetrievalLog |
| 原型 Schema 失败 | 不写 htmlSnapshot；Spec 不动 |
| 合规失败 | 不可定稿；可继续编辑/预览 |
| Adapter / 端点不可用 | 接口保留、可降级提示；编辑区内容保留 |

---

## 15. 协作门禁（人工审核）

每个实现计划中的微任务完成后，**必须停下来**等待人工审核与测试，通过后方可开始下一任务。Agent / 执行者不得擅自连做多项。

任务交付物须包含「改动说明」：

| 项 | 要求 |
|----|------|
| 改动文件列表 | 本次新增/修改/删除的全部路径 |
| 逐文件说明 | 每个文件改了什么、为什么 |
| 需人工补充/完善 | 配置项、密钥、种子数据、文案、未决业务点等 |
| 测试方法 | 可复制执行的命令与预期结果；手工步骤写清 |

人工结论为 Pass 后才进入下一项；Fail 则先修本项。

---

## 16. 测试与验收

### 16.1 测试

- 单元：标签语料过滤；合规合并与最高严重级；`readyForPrototype`；HTML 消毒
- 契约：Guide/Compliance Schema 与失败重试
- 渲染：最小 Spec → 双栏 HTML 含双向 `REQ-xxx`
- 前端（UI 恢复后）：门禁未过禁用生成原型；无标签禁止检索生成

### 16.2 验收（API-First 阶段）

主验收为 pytest / HTTP 断言；端到端可用脚本或 curl/httpx 走通：

双标签需求 → 引导（可 stub）→ 原型 → 合规 → finalize → 下载 HTML（含 REQ 互跳）。

不做依赖真实浏览器页面的 E2E，延后到 UI 恢复后。

### 16.3 验收（完整 P0，含 UI）

1. 标签化：知识必标或公共；需求多选；检索不串未选标签
2. 引导式三种入口 + 向导 + 对话；未确认方案阻塞原型
3. 完备度门禁 + N/A；中保真原型 + REQ 双向标注
4. 仅一份左右分栏 PRD HTML 定稿导出
5. 多标签合规合并；阻断未清不可定稿；可审计
6. 正式 8 业务线条标签种子 + 公共知识可演示

### 16.4 恢复 UI 工作的前提

同时满足后再实现工作台页面：

1. 产品原型 / 工作台 UI 方向已确认（可另立 UI 设计规格）
2. API-First 主路径（至原型导出与 Finalize）验收通过

---

## 17. 决策锁定

| 议题 | 结论 |
|------|------|
| 知识检索 | 严格按所选标签 ∪ 公共 |
| 合规 | 按标签分别跑并合并；任一阻断不可定稿 |
| 完备度 | 结构化门禁 + N/A；未确认方案阻塞 |
| 原型保真度 | 中保真交互 |
| 标注联动 | REQ-xxx 双向跳转 |
| 原型引擎 | 纯模板渲染（DaisyUI/Tailwind）；不接 GrapesJS/OpenUI |
| 引导 UI | 混合：入口初稿 → 向导 → 对话侧栏 |
| 交付物 | 仅一份左右分栏 PRD HTML |
| 业务线条名单 | 见 §4.1.1 共 8 条 |
| 近期执行 | API-First；工作台页面待 UI 定稿后再开 |
| 默认可视 HTML | 可替换默认实现，非最终产品 UI |
| 模型出站 | 前期本地 env 直连 OpenAI 兼容端点；LiteLLM 后续再配；业务只经 AiGatewayAdapter |
| 任务推进 | 每微任务交付改动说明后停；人工审核+测试 Pass 再开下一项 |
