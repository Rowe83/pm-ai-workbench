# PM AI Workbench

面向产品经理的一站式 AI 工作台：把需求洞察、引导式 PRD 生产、合规预检、评审与迭代跟踪收拢到统一入口，形成「AI 出草稿、PM 做决策」的人机协同模式。

## 项目简介

产品经理在需求从线索到立项的链路中，常面临线索散落、PRD 重复劳动、合规事后暴露、多系统切换等问题。本项目以智能体与知识检索为引擎，优先打通 **生产质量闭环**（引导完善 → 原型与 PRD → 合规定稿），再扩展洞察入口与跟踪汇报能力。

试用期量化目标（按阶段验收）：

| 指标 | 目标 | 主验收阶段 |
|------|------|------------|
| PRD 初稿产出时间缩短 | 60% | P0 |
| 需求提交前合规预检覆盖 | 全覆盖（P0 范围） | P0 |
| 需求线索汇聚人工耗时下降 | 50% | P1 |
| 评审一次通过率提升 / 周报耗时下降等 | 见需求文档 | P2+ |

## 核心能力与分期

| 阶段 | 范围 |
|------|------|
| **P0** | 轻量需求池（业务线条多标签）、引导式需求分析与 PRD（中保真原型 + 左右分栏 HTML）、合规预检、按标签知识库 |
| **P1** | 需求洞察 Inbox（多源汇聚、去重打标，确认后入池） |
| **P2+** | 评审助理、ONES 跟踪、周报草稿、查重与影响面、管理驾驶舱 |

**P0 主路径**：建需求（选标签）→ 引导完善 Spec → 完备度门禁 → 生成带 `REQ` 标注的中保真原型 → 双栏 PRD 预览 → 合规预检 → PM 确认定稿 → 导出同一份 HTML。

所有智能体产出均为草稿，须经 PM 确认后方可定稿/导出。

## 技术栈

| 层级 | 选型 |
|------|------|
| 前端 | Next.js（App Router）+ Tailwind CSS + shadcn/ui |
| 后端 | Python FastAPI + LangGraph + Pydantic |
| 数据 | PostgreSQL（含 pgvector）、Redis、S3 兼容对象存储 |
| 模型网关 | **LiteLLM Proxy**（业务侧统一经网关调用，禁止直连厂商原生端点） |
| 原型/导出 | 结构化 `RequirementSpec` → 受信 UI 模板渲染 → 左右分栏 PRD HTML |

## 仓库现状

当前仓库以 **需求、设计规格与实施计划** 为主。**产品原型与工作台 UI 尚未定稿**；近期按 [API-First 策略](docs/superpowers/specs/2026-10-28-p0-api-first-design.md) 优先落地后端与 HTTP 契约（微任务 T1–T9 / T8.3），前端页面（T10–T12）暂停。Jinja 双栏 HTML 仅为可替换默认导出实现，不代表最终产品 UI。

开发前请先阅读现行设计规格与 API-First 门控，避免按已废止旧稿或未确认的 UI 假设实现。

## 文档索引

| 文档 | 说明 |
|------|------|
| [需求文档（分期修订）](docs/pm-ai-workbench/pm-ai-workbench-requirements.md) | 做什么、何时做、业务约束 |
| [P0 修订设计规格（现行）](docs/superpowers/specs/2026-10-23-pm-ai-workbench-p0-revision-design.md) | 模块、数据模型、AI/API、验收细则 |
| [P0 API-First 执行策略](docs/superpowers/specs/2026-10-28-p0-api-first-design.md) | UI 待定期间的范围门控与验收方式 |
| [P0 修订实施计划](docs/superpowers/plans/2026-10-23-pm-ai-workbench-p0-revision.md) | 任务拆解与落地步骤（含完整代码片段） |
| [P0 微任务与 Review 清单](docs/superpowers/plans/2026-10-27-pm-ai-workbench-p0-micro-tasks.md) | 小任务粒度执行；T10–T12 已 Paused |
| [P0 旧设计规格](docs/superpowers/specs/2026-10-21-pm-ai-workbench-p0-design.md) | **已废止**，勿再实现 |
| [README 设计说明](docs/superpowers/specs/2026-10-27-readme-design.md) | 本入口文档的编写约定 |

## 工程约定（摘要）

完整约束见根目录 [`.cursorrules`](.cursorrules)。开发时请至少遵守：

1. **模型调用**：一律经 LiteLLM Proxy / `AiGatewayAdapter`，业务代码不持有厂商 Key。
2. **前后端契约**：TypeScript 严格模式（禁用 `any`）；接口用 Interface / Pydantic Schema 对齐。
3. **Prompt 外置**：系统提示词与模板放在 `services/ai_engine/prompts/`，禁止硬编码进业务逻辑。
4. **长文本流式**：PRD 等长生成用 SSE；前端做增量渲染。
5. **小步快跑**：单次只做单一功能点或 Agent 节点，并补对应测试。

## 规划目录（待落地）

```text
pm-ai-workbench/
├── web/                 # Next.js 前端工作台
├── services/            # FastAPI / AI 引擎等后端
│   └── ai_engine/
│       └── prompts/     # Prompt 模板（yaml / 文本）
├── docs/                # 需求、设计、计划（已有）
├── .cursorrules         # Agent / 协作约束
└── README.md
```

脚手架就绪后，将在此补充「快速开始」（环境依赖、安装与本地启动）。

## 贡献

本仓库为内部协作项目。提交代码或文档前，请对齐现行 P0 修订设计规格与需求文档中的标签/合规/导出约定；不确定的业务或第三方字段请先确认，勿臆造。
