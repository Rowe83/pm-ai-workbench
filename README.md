# PM AI Workbench

面向产品经理的一站式 AI 工作台：以**对话为主轴**，把「碎片线索 → 聊清结论 → 出原型 → 改原型 → 出文档 → 打包交付」收成一条流水线。AI 生成 / 分析，PM 审查确认后状态流转。

## 项目简介

确认交互见可交互原型 [`docs/prototype-workbuddy/`](docs/prototype-workbuddy/)。产品权威说明见 [`docs/需求设计.md`](docs/需求设计.md)。

试用期量化目标（按阶段验收）：

| 指标 | 目标 | 主验收阶段 |
|------|------|------------|
| 主闭环可演示（线索→交付包） | 端到端可走通 | P0 |
| PRD 初稿产出时间缩短 | 60% | P0 |
| 红级文档缺口打包可阻断 | 可测 | P0 |
| 线索汇聚耗时下降 / 密级路由等 | 见需求文档 | P0.5+ |

## 核心能力与分期

| 阶段 | 范围 |
|------|------|
| **P0** | 主闭环竖切。**实现顺序**：① 工作台 UI（Next.js，Mock 可走查）→ ② 知识库完整功能 → ③ 流水线 API/Agent 接线（聊需求/画布/文档/交付包等） |
| **P0.5** | 四模式圆桌、影响面检查、飞书侧入口、密级路由落地、流程图/思维导图工具台等 |
| **P1 / P2+** | 连接器生产化、合规检查单、评审/ONES/周报/驾驶舱等 |

**P0 主路径**：收集箱或聊需求 → 挂到需求并采纳结论 → 生成探索稿 → 画布改定稿 → 生成文档（补缺口）→ 打包 → 分享只读页。

所有智能体产出均为草稿；探索稿不可打包；须经 PM 确认后定稿 / 交付。

## 技术栈

| 层级 | 选型 |
|------|------|
| 前端 | Next.js（App Router）+ Tailwind CSS + shadcn/ui |
| 后端 | Python FastAPI + LangGraph + Pydantic |
| 数据 | PostgreSQL（pgvector 后挂）、Redis、S3 兼容对象存储 |
| 模型出站 | **`AiGatewayAdapter`**（前期本地 OpenAI 兼容端点；后续 LiteLLM Proxy） |
| 原型 / 文档 | Proto DSL（JSON）为源头 → 文档条款 + 缺口 → 交付包 |

## 快速开始

### 前端（工作台 UI）

```bash
cd web
npm install
npm run dev
```

浏览器打开 [http://localhost:3000](http://localhost:3000)。

### 后端（Wave K 起）

```bash
cp .env.example .env
docker compose up -d db   # Postgres → localhost:5433

cd api
python3 -m venv .venv && source .venv/bin/activate
pip install -e ".[dev]"
alembic upgrade head
uvicorn app.main:app --reload --port 8091
```

健康检查：`GET http://127.0.0.1:8091/health` → `{"status":"ok"}`。  
业务线：`GET http://127.0.0.1:8091/api/v1/biz-lines`（10 条种子）。  
前端通过 `NEXT_PUBLIC_API_BASE`（见 `web/.env.example`）指向 API；本机 `:8000` 常被 nginx 占用，默认示例用 `8091`。

## 仓库现状

- 交互原型已确认（`docs/prototype-workbuddy/`）。
- 需求设计、立项需求、设计规格、P0 实现计划已按「对话流水线」对齐。
- **次序 1 · UI 可走查**已落地（`web/` Mock）；**次序 2 · 知识库**自 Wave K 起接真实 API。
- 开发前请读现行规格，**勿再按 2026-10-29 引导式 Spec / 双栏 HTML 方案实现**。

## 文档索引

| 文档 | 说明 |
|------|------|
| [需求设计.md](docs/需求设计.md) | 产品与交互权威说明（全量） |
| [需求文档（分期）](docs/pm-ai-workbench/pm-ai-workbench-requirements.md) | P0 切什么、不切什么 |
| [设计规格](docs/superpowers/specs/2026-11-05-pm-ai-workbench-pipeline-design.md) | 模块、领域模型、Agent、API |
| [原型画布详设](docs/superpowers/specs/2026-11-05-proto-canvas-design.md) | 画布 DSL、交互、P0/P0.5 能力 |
| [知识库详设](docs/superpowers/specs/2026-11-05-knowledge-library-design.md) | 业务线库、检索鉴权、引用与密级 |
| [P0 实现计划](docs/superpowers/plans/2026-11-05-pm-ai-workbench-p0-pipeline.md) | 微任务拆解与顺序 |
| [交互原型](docs/prototype-workbuddy/) | 确认后的 UI / 流程演示 |
| ~~2026-10-29 设计 / 计划~~ | **已废止** |

## 工程约定（摘要）

完整约束见 [`.cursorrules`](.cursorrules)。

1. **模型调用**：一律经 `AiGatewayAdapter`；Key 不入库、不下发前端。
2. **前后端契约**：TypeScript 严格（禁用 `any`）；Interface / Pydantic 对齐。
3. **Prompt 外置**：`services/ai_engine/prompts/`。
4. **长文本流式**：SSE + 前端增量渲染。
5. **小步快跑 + 人工门禁**：单次一个微任务；人审通过后再下一项。

## 规划目录

```text
pm-ai-workbench/
├── web/                 # Next.js 工作台（待按计划落地）
├── api/                 # FastAPI（待按计划落地）
├── services/ai_engine/prompts/
├── docs/                # 需求设计、原型、设计规格、实现计划
│   └── prototype-workbuddy/  # 确认后的交互原型
├── .cursorrules
└── README.md
```

## 贡献

对齐现行设计规格与 [`docs/需求设计.md`](docs/需求设计.md)。不确定的业务或第三方字段请先确认，勿臆造。
