# PM AI 工作台 — P0 设计规格

> **Superseded（已废止）**  
> 本文已被 [`2026-10-23-pm-ai-workbench-p0-revision-design.md`](./2026-10-23-pm-ai-workbench-p0-revision-design.md) 取代。  
> 请勿按本文实现：强隔离 / 唯一业务线条 / 一次性 DocGen / 旧版文档型 HTML 等模型均已修订。  
> 现行需求：[`../../pm-ai-workbench/pm-ai-workbench-requirements.md`](../../pm-ai-workbench/pm-ai-workbench-requirements.md)

- **状态**：Superseded（2026-10-23）
- **日期**：2026-10-21
- **需求来源**：[`../../pm-ai-workbench/pm-ai-workbench-requirements.md`](../../pm-ai-workbench/pm-ai-workbench-requirements.md)（已修订，以现行稿为准）
- **范围**：P0 only（历史稿：轻量需求池、需求分析与 PRD、合规预检、知识库、业务线条混合隔离、可交互 HTML 产出）

---

## 1. 目标与非目标

### 1.1 目标

在统一工作台内完成：

1. 按业务线条隔离知识与合规资产，并支持工作区切换线条上下文。
2. 轻量需求池管理需求生命周期至定稿。
3. AI 辅助生成需求分析报告与 PRD（结构化草稿 → 可交互 HTML 预览/导出）。
4. 定稿前按线条检查单做合规预检；阻断级风险未清除不可定稿。
5. 知识库按「线条空间 + 公共空间」组织，供生成检索；先元数据/关键词，后向量 RAG。

### 1.2 非目标（P0 不做）

- 需求洞察收件箱与采集智能体（P1）
- 评审助理、ONES 回流、周报、驾驶舱、查重影响面（P2+）
- 在线批注/评论、原型热区、HTML 内再次调用 AI
- P0 启动即微服务拆分、完整向量运维台
- 监管口径终审类正式合规审批流

---

## 2. 技术选型（已锁定）

| 层 | 选型 | 说明 |
|----|------|------|
| 前端 | Next.js + Tailwind CSS + shadcn/ui | 工作台 UI；文档预览与交互 |
| 后端 | Python + FastAPI **模块化单体** | `api` / `agents` / `knowledge` / `compliance` / `render` 分区；P0 单进程 |
| 数据 | PostgreSQL + 对象/本地文件存储 | 元数据与文档版本；附件与 HTML 快照 |
| AI | **LiteLLM Proxy** + `AiGatewayAdapter` | P0 **自建**网关；OpenAI 兼容；可路由 Deepseek 等，**不做厂商/型号强制限制**；业务侧唯一出站 |
| 向量 | 后挂（L4） | 不阻塞 P0 主路径验收 |
| 部署建议 | Next.js `standalone` + FastAPI + LiteLLM（compose/k8s） | 内网友好；避免依赖公有 Edge |

**明确不采用（本项目）**：SoybeanAdmin + NaiveUI 作为主前端；Node.js 作为 AI/业务主后端。

---

## 3. 架构

```text
┌─────────────────────────────────────────────┐
│  Next.js Workbench                          │
│  BizLine Switch · Requirement Pool ·        │
│  Doc Workspace (preview/export HTML) ·      │
│  Compliance Panel · Knowledge Admin         │
└──────────────────┬──────────────────────────┘
                   │ HTTPS / JSON
┌──────────────────▼──────────────────────────┐
│  FastAPI Modular Monolith                   │
│  ├─ api          REST / auth context        │
│  ├─ agents       DocGen / Compliance        │
│  ├─ knowledge    spaces, docs, retrieve     │
│  ├─ compliance   checklists, runs           │
│  └─ render       structured → HTML          │
└───────┬──────────────────────────┬──────────┘
        │                          │
   PostgreSQL + Files        AiGatewayAdapter
                                   │  OpenAI-compatible
                              LiteLLM Proxy
                                   │
                        Deepseek / 其他模型（配置）
```

**网关约定（P0 已锁定）**：无既有公司中台时自建 LiteLLM；`AiGatewayAdapter` 只调 LiteLLM 的 `/v1/chat/completions`；默认模型等由环境变量/LiteLLM config 配置，不写死厂商。日后换公司中台只需改 `base_url`（及鉴权），智能体代码不变。

P1+ 再增加 Integration Adapters（飞书 / ONES）；P0 不启用。

---

## 4. 业务线条混合隔离

### 4.1 规则

| 资源 | 方式 |
|------|------|
| KnowledgeSpace / KnowledgeDoc | 强隔离：`bizLine` 或 `public` |
| ComplianceChecklist / Prompt·Template | 强隔离：线条覆盖优先，否则公共回退（只读公共，克隆后改线条副本） |
| Requirement 及文档版本 | 创建时绑定唯一 `bizLineId`；原则上不可改绑 |
| User | `UserBizLine` 多对多授权；UI「当前线条」 |

线条名单配置化：`BizLine(code, name, status)`；占位如 `finance`、`smart_product`，正式名单后续补充。

### 4.2 检索语料

```text
effectiveCorpus = published docs in (public ∪ currentBizLine)
assert all retrieval hits ∈ effectiveCorpus
log RetrievalLog(requirementId, query, hitDocIds)
```

切换当前线条：清空未保存的他线条检索缓存；打开他线条需求时提示切回所属线条再编辑。

---

## 5. P0 模块

| 模块 | 职责 |
|------|------|
| 业务线条上下文 | 当前线条、可访问列表、切换确认 |
| 轻量需求池 | CRUD、筛选、状态机、进入工作区 |
| 分析/PRD 工作区 | 生成、编辑结构化源、HTML 预览与导出 |
| 合规预检 | 加载线条检查单、跑批、展示风险、卡定稿 |
| 知识库 | 空间管理、上传、待审/已发布、供检索 |

---

## 6. 需求状态机

```text
draft
  → analyzing          # 需求分析
  → prd_drafting       # PRD
  → compliance_pending # 已提交预检或待处理风险
  → finalized          # PM 定稿

规则：
- 未定稿可回退上一态
- finalized 仅允许「开修订版」→ 新 DocumentVersion，状态回到 draft 或 prd_drafting
- 存在未处理 level=block 的合规项 → 禁止 finalized
- 状态变更不调用 ONES（P2+）
```

---

## 7. 主流程

```text
1. 选择业务线条
2. 新建需求（title, summary, 可选附件）
3. 生成需求分析：retrieve → DocGenAgent → 编辑 source → 确认分析稿
4. 生成 PRD：以分析稿 + retrieve 为上下文 → 编辑 source
5. 合规预检：Checklist(bizLine) → ComplianceAgent → 处理风险
6. 确认定稿：render HTML snapshot → status=finalized → 可下载 HTML
```

---

## 8. 文档生成与可交互 HTML

### 8.1 双轨存储

| 字段 | 用途 |
|------|------|
| `DocumentVersion.source` | 结构化 JSON/Markdown 章节；可单章重生成、diff、开修订 |
| `DocumentVersion.htmlSnapshot` | 定稿时渲染的可交互 HTML；导出即此份 |

### 8.2 渲染原则

- LLM **不直接**产出带任意脚本的完整工程 HTML。
- `render` 模块用受信模板将 `source`（+ 可选合规摘要）渲染为 HTML。
- 导出前消毒：去除内联事件处理器与外部脚本；交互仅使用打包的静态 JS。

### 8.3 P0 交互基线

- 目录锚点导航、回到顶部
- 章节折叠/展开
- 合规风险条目可展开详情（若已跑预检）
- 打印友好样式（浏览器打印/PDF）

### 8.4 非目标交互

HTML 内调 AI、登录态、写回需求池、在线批注/热区。

---

## 9. 数据模型（逻辑）

```text
BizLine              id, code, name, status
UserBizLine          userId, bizLineId, role(viewer|editor|admin)

Requirement          id, bizLineId, title, summary, status, createdBy, timestamps
DocumentVersion      id, requirementId, type(analysis|prd),
                     source, htmlSnapshot, version, status(draft|confirmed)

ComplianceChecklist  id, bizLineId | null(public), items[]
ComplianceRun        id, requirementId, checklistId, resultItems[], createdAt
  resultItem: clauseId, level(block|warn|info), message, suggestion

KnowledgeSpace       id, scope(bizLine|public), bizLineId?, name
KnowledgeDoc         id, spaceId, title, tags[], status(pending|published),
                     content|fileMeta, updatedAt
RetrievalLog         id, requirementId, query, hitDocIds[], createdAt

AuditLog             actor, action, resourceType, resourceId, payload, createdAt
```

---

## 10. AI 分层与智能体

### 10.1 分层

| 层 | 内容 | P0 |
|----|------|-----|
| L1 | 知识组织与发布 | 必做 |
| L2 | 关键词 + 元数据/目录检索 + RetrievalLog | 必做 |
| L3 | DocGen / Compliance via LiteLLM（Deepseek 等可配置模型） | 必做（网关不可用时接口保留、可降级提示）；不锁定单一型号 |
| L4 | 向量 RAG | P0 末或紧随，不阻塞主验收 |

### 10.2 智能体契约

**DocGenAgent**

- In: requirement meta, userHint, retrievalChunks, templateId
- Out: structuredDocument (sections)
- Side effects: 写 draft DocumentVersion.source；写 RetrievalLog

**ComplianceAgent**

- In: structuredDocument（或抽取文本）, checklist
- Out: ComplianceResultItem[]
- Side effects: 写 ComplianceRun；不改 finalized

禁止：智能体直连飞书/ONES；跨线条检索；自行定稿。

---

## 11. API 边界（逻辑）

```text
GET/POST  /biz-lines
GET/PATCH /me/context                    # 当前线条
CRUD      /requirements
POST      /requirements/{id}/documents/generate   # type=analysis|prd
GET       /requirements/{id}/documents/{vid}/preview-html
GET       /requirements/{id}/documents/{vid}/export-html
POST      /requirements/{id}/compliance/run
POST      /requirements/{id}/finalize
CRUD      /knowledge/spaces|docs
POST      /knowledge/retrieve            # 内部亦可被 agents 调用
```

- 前端只调 FastAPI；不持有模型 Key。
- `AiGatewayAdapter` 封装 LiteLLM（`stub` | `live`）；`live` 走 OpenAI 兼容 `POST {base_url}/v1/chat/completions`；`model` 可配置（如 `deepseek-chat`），**不强制绑定单一厂商**；超时/4xx/5xx 映射为可重试错误，保留编辑区内容。
- 厂商 API Key 仅写入 LiteLLM 配置；FastAPI 只持有访问 LiteLLM 的 master/virtual key（若启用）。
- 支持按 section 重试生成。

---

## 12. 安全

1. 模型调用统一经 `AiGatewayAdapter` → **LiteLLM Proxy**；可使用 Deepseek 等大模型，**不做厂商/型号强制限制**；厂商 Key 仅在 LiteLLM，禁止前端或业务模块直连模型 SDK。
2. 草稿人工确认；block 未清零不可 finalize。
3. 检索强制 bizLine 过滤；集成测试覆盖串料用例。
4. HTML 消毒 + 受信静态交互脚本。
5. 入库/送模前基础 PII 规则扫描（命中待审或打码）。
6. 生成、检索、合规、定稿、导出写 AuditLog。

---

## 13. 错误与降级

| 情况 | 行为 |
|------|------|
| 网关失败/超时 | 可重试错误；保留上次 source |
| 知识未命中 | 允许纯 LLM 生成；UI 提示「未命中线条知识」 |
| L4 未就绪 | 使用 L2；不阻塞主流程 |
| 存在 block | 禁止 finalize 与正式 htmlSnapshot |

---

## 14. P0 验收标准

1. 可配置 ≥2 条占位线条 + 1 公共知识空间；切换线条后检索范围正确。
2. 需求池可走完至 `finalized`（含修订版路径说明或实现其一）。
3. 可生成分析与 PRD 的 structured source，并预览/导出可交互 HTML（目录、折叠等基线）。
4. 按线条检查单产出风险列表；存在 block 时不可定稿。
5. 知识上传 → pending/published；生成仅命中本线条 ∪ 公共；存在 RetrievalLog。
6. 无 PM 确认不定稿；导出 HTML 已消毒。
7. 串料用例：线条 A 不能召回线条 B 私有已发布知识。

---

## 15. 测试要点

- 单元：bizLine 过滤、状态机非法迁移、HTML sanitizer。
- API：生成/合规/定稿权限与线条校验。
- 契约：DocGen / Compliance 入参出参 schema。
- 手工：双线条切换 + 导出 HTML 离线打开交互是否正常。

---

## 16. 实现顺序建议（供后续 writing-plans）

1. 仓库脚手架：Next.js 工作台壳 + FastAPI 单体骨架 + PG schema
2. BizLine / 权限 / 当前上下文
3. Requirement 状态机 CRUD
4. Knowledge L1 + L2 retrieve
5. DocGenAgent + render HTML preview/export
6. Compliance checklist + run + finalize 门禁
7. AuditLog + 串料测试
8. （可选）L4 向量检索替换/增强 L2

---

## 17. 开放项

| 项 | 状态 |
|----|------|
| 业务线条正式名单与管理员 | 后续补充（配置占位即可开工） |
| LiteLLM 部署形态（compose 单机 vs 带 Redis）与默认可路由模型 | P0 可用 compose 单机；型号以 LiteLLM config / env 为准，建议默认 Deepseek |
| 统一登录（SSO）对接方式 | 实现前与安全确认；P0 可先内网账号 Mock |
| 前后端仓库拆分与 CI | 实现计划阶段确定 |

---

## 18. 修订记录

| 日期 | 说明 |
|------|------|
| 2026-10-21 | 初稿：分期 P0 设计；混合隔离；AI 分层；HTML 产出；锁定 Next.js + FastAPI |
| 2026-10-21 | 修订：AI 中台网关可路由 Deepseek 等大模型；取消「仅单一内网模型 / 禁外部」强制限制；仍统一经网关出站 |
| 2026-10-21 | 锁定：P0 无既有中台 → 自建 **LiteLLM Proxy**；`AiGatewayAdapter` 走 OpenAI 兼容协议 |
