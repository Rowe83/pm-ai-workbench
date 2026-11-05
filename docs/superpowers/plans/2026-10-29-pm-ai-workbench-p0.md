# PM AI 工作台 P0 实现计划（已废止）

> **SUPERSEDED（2026-11-05）**  
> 本计划对应旧方案「引导式 Spec + 双栏 HTML / API-First」。  
> **现行计划**：[`2026-11-05-pm-ai-workbench-p0-pipeline.md`](./2026-11-05-pm-ai-workbench-p0-pipeline.md)  
> **现行设计**：[`../specs/2026-11-05-pm-ai-workbench-pipeline-design.md`](../specs/2026-11-05-pm-ai-workbench-pipeline-design.md)  
> **请勿按本文继续执行微任务。**

> **For agentic workers:** DO NOT implement this plan. Use the 2026-11-05 pipeline plan instead.

**Goal:** 交付 P0 垂直切片：业务线条标签化、轻量需求池、引导式 RequirementSpec 完善、中保真原型 + REQ 标注、左右分栏 PRD HTML 定稿导出、多标签合规预检、按标签过滤的知识库检索。近期按 API-First：先完成后端与 HTTP 契约（T1–T9 / T8.3），工作台页面（T10–T12）Paused。

**Architecture:** 仓库内 `api/`（FastAPI 模块化单体）+ `web/`（Next.js App Router，待 UI 定稿后实现）。模型调用仅经 `AiGatewayAdapter`；前期本地 env 配置 OpenAI 兼容端点（CI 用 stub），LiteLLM Proxy 后续再接入。知识检索强制 `public ∪ selectedTags`。唯一交付物为 `prd_bundle` 双栏 HTML（`source` = RequirementSpec，`html_snapshot` = 定稿快照）。

**Tech Stack:** Next.js 15 + Tailwind CSS + shadcn/ui；Python 3.12 + FastAPI + SQLAlchemy 2 + Alembic + PostgreSQL；AiGatewayAdapter（前期本地直连 / 后续 LiteLLM）；Jinja2 + DaisyUI/Tailwind 受信模板；bleach 消毒；pytest + httpx。

**设计规格：** [`../specs/2026-10-29-pm-ai-workbench-p0-design.md`](../specs/2026-10-29-pm-ai-workbench-p0-design.md)

## Global Constraints

- 前端：仅 Next.js + Tailwind CSS + shadcn/ui；组件单文件 < 500 行。
- 后端：FastAPI 模块化单体；P0 不拆微服务。
- TypeScript 严格模式；禁止 `any`；前后端契约用 Interface / Pydantic。
- AI 出站：业务只经 `AiGatewayAdapter`；**前期**本地 env 配置 `base_url` / `api_key` / `model`（OpenAI 兼容）；**LiteLLM 后续再配**，不阻塞前期任务。禁止在 Agent/Service 散落厂商 SDK；Key 不入库、不下发前端。
- Prompt：统一放 `services/ai_engine/prompts/`（yaml/文本模板），禁止硬编码在 Python 业务逻辑。
- 检索：仅已发布文档且 `(public) OR (doc.tags ∩ requirement.tags ≠ ∅)`；禁止跨未选标签静默召回。
- LLM 不得直接产出可执行 HTML；仅 `render` 模板 + 消毒器生成。
- 原型引擎：DaisyUI/Tailwind 模板渲染；禁止 GrapesJS / OpenUI 作 P0 主引擎。
- 完备度门禁未通过禁止生成原型；存在未处理 `block` 禁止 `finalized`。
- 不单独导出分析报告；交付仅一份左右分栏 PRD HTML。
- 业务线条名单配置化；P0 种子为正式 8 标签：`intensive`、`value_added`、`service_system`、`marketing`、`financial_product`、`fund_advisory`、`advisory_team`、`credit_trading`。单测可用其中 ≥2 条（建议 `financial_product` + `fund_advisory`）。
- API-First：Active 终点为 T9.3 + T8.3；T10–T12 待 UI 确认；主验收用 pytest / HTTP，不做浏览器 E2E。
- Jinja 双栏 HTML 为可替换默认实现，不代表最终产品 UI。
- **人工门禁**：每完成一个微任务必须停；输出完整改动说明；等人工审核与测试 Pass 后再开下一项。禁止连做多项。
- 提交：Conventional Commits（`feat:` / `fix:` / `test:` / `chore:`）；不入库密钥。人审通过后再 commit（或按人工指示提交）。

## 文件地图

```text
pm-ai-workbench/
├── README.md
├── docker-compose.yml          # 前期仅 db；litellm 服务后续再加
├── .env.example                # 本地模型 base_url / api_key / model 占位
├── litellm/config.yaml         # 后续接入时再启用
├── services/ai_engine/prompts/
│   ├── guide_bootstrap.yaml
│   ├── guide_turn.yaml
│   ├── guide_suggest.yaml
│   └── compliance_check.yaml
├── api/
│   ├── pyproject.toml
│   ├── alembic.ini
│   ├── alembic/versions/
│   ├── app/
│   │   ├── main.py
│   │   ├── config.py
│   │   ├── db.py
│   │   ├── deps.py
│   │   ├── models/
│   │   │   ├── biz_line.py
│   │   │   ├── requirement.py
│   │   │   ├── document.py
│   │   │   ├── knowledge.py
│   │   │   ├── compliance.py
│   │   │   └── audit.py
│   │   ├── schemas/
│   │   │   ├── biz_line.py
│   │   │   ├── requirement.py
│   │   │   ├── requirement_spec.py
│   │   │   ├── prototype.py
│   │   │   ├── knowledge.py
│   │   │   └── compliance.py
│   │   ├── api/
│   │   │   ├── biz_lines.py
│   │   │   ├── me.py
│   │   │   ├── requirements.py
│   │   │   ├── guide.py
│   │   │   ├── prototype.py
│   │   │   ├── compliance.py
│   │   │   └── knowledge.py
│   │   ├── knowledge/retrieve.py
│   │   ├── agents/
│   │   │   ├── gateway.py
│   │   │   ├── guide.py
│   │   │   └── compliance.py
│   │   ├── compliance/merge.py
│   │   ├── services/
│   │   │   ├── completeness.py
│   │   │   ├── requirements.py
│   │   │   └── finalize.py
│   │   └── render/
│   │       ├── prototype_model.py
│   │       ├── html.py
│   │       ├── sanitize.py
│   │       └── templates/
│   │           ├── dual_pane.html.j2
│   │           └── prototype_page.html.j2
│   └── tests/
└── web/                    # Wave E；UI 定稿前不实现
    ├── package.json
    ├── src/app/
    │   ├── layout.tsx
    │   ├── page.tsx
    │   ├── requirements/page.tsx
    │   ├── requirements/[id]/page.tsx
    │   └── knowledge/page.tsx
    ├── src/components/
    │   ├── tag-filter.tsx
    │   ├── requirement-table.tsx
    │   ├── guided-workspace/
    │   ├── dual-pane-preview.tsx
    │   ├── compliance-panel.tsx
    │   └── knowledge-browser.tsx
    └── src/lib/api.ts
```

## 规则

1. 严格按依赖顺序；**一次只做一个微任务**。
2. 任务代码与自测完成后，**立即停止**，按下方「任务交付模板」输出改动说明，**等待人工审核与测试**。
3. 仅当人工明确回复 **Pass / 继续下一项** 后，方可开始下一微任务；Fail 则先修本项，不得跳过。
4. 交付说明须覆盖：改动文件列表、逐文件说明、需人工补充/完善处、可执行测试步骤与预期。
5. Review 时核对「预期改动点」：多改了要说明原因；少改了视为未完成。
6. 本期 Active 终点为 T9.3 + T8.3；无 UI E2E，用 pytest / HTTP 验收主路径。
7. Agent 不得在设计规格 §16.4 条件满足前实现 Wave E。

---

## 任务交付模板（每项任务结束后由执行者输出，供人工审核）

```markdown
### 任务交付: Txx.y — <标题>

#### 1. 改动文件列表
| 路径 | 操作（新增/修改/删除） |
|------|------------------------|
| `path` | 新增 |

#### 2. 逐文件改动说明
| 路径 | 说明（改了什么 / 为什么） |
|------|---------------------------|
| `path` | … |

#### 3. 需人工补充或完善
- [ ] （配置 / 密钥 / 文案 / 业务未决 / 无则写「无」）

#### 4. 如何测试（请人工执行）
1. 命令或步骤：`…`
2. 预期结果：…
3. （可选）失败时常见原因：…

#### 5. 执行者自测摘要
- 已跑命令与结果：…
- 越界改动：（无则写「无」）
- 风险 / 后续：（可选）

#### 6. 请人工填写
- 审核人 / 日期：
- 测试结果：Pass / Fail（Fail 原因）
- 是否允许开始下一项：是 / 否
```

> **硬门禁：** 未收到人工「允许开始下一项」前，不得启动下一微任务。

---

## 总览

| 微任务 | 标题 | 依赖 | 状态 |
|--------|------|------|------|
| T1.1 | Compose（Postgres）+ 本地模型 env 占位 | — | Active |
| T1.2 | API 工程骨架（config/db） | T1.1 | Active |
| T1.3 | Health 端点 + 单测 | T1.2 | Active |
| T2.1 | BizLine 模型与种子数据 | T1.3 | Active |
| T2.2 | 用户标签依赖（deps） | T2.1 | Active |
| T2.3 | 标签列表 / accessible-tags API | T2.2 | Active |
| T3.1 | Requirement / Document 模型与 Schema | T2.3 | Active |
| T3.2 | 需求服务（CRUD + 状态机） | T3.1 | Active |
| T3.3 | 需求池 HTTP API + 单测 | T3.2 | Active |
| T4.1 | 知识库模型 | T3.3 | Active |
| T4.2 | 严格标签检索 + RetrievalLog | T4.1 | Active |
| T4.3 | 知识库 HTTP API + 单测 | T4.2 | Active |
| T5.1 | RequirementSpec Schema | T3.3 | Active |
| T5.2 | 完备度门禁服务 + 单测 | T5.1 | Active |
| T6.1 | Guide / Compliance Prompt 模板 | T1.3 | Active |
| T6.2 | AiGatewayAdapter（含 stub） | T6.1 | Active |
| T6.3 | GuideAgent + 单测 | T6.2, T5.1 | Active |
| T7.1 | Guide bootstrap/turn/suggest API | T6.3, T4.2, T5.2 | Active |
| T7.2 | Spec GET/PATCH + 引导状态写回 | T7.1 | Active |
| T8.1 | 合规模型 + merge 合并逻辑 | T5.2 | Active |
| T8.2 | ComplianceAgent(stub) + run API | T8.1, T6.2 | Active |
| T8.3 | Finalize 定稿门禁 + 单测 | T8.2, T9.3 | Active |
| T9.1 | PrototypeModel 构建 | T5.2 | Active |
| T9.2 | Jinja 双栏模板 + sanitize | T9.1 | Active |
| T9.3 | 原型生成 / 预览 / 导出 API | T9.2 | Active |
| T10.1 | Next.js + Tailwind + shadcn 脚手架 | T1.3 | **Paused** |
| T10.2 | 前端 types + api client（需求/标签） | T10.1, T3.3 | **Paused** |
| T10.3 | TagFilter + 需求列表页 | T10.2 | **Paused** |
| T11.1 | 引导入口 EntryPanel | T10.3, T7.2 | **Paused** |
| T11.2 | Wizard + ConfirmCard + CompletenessBar | T11.1 | **Paused** |
| T11.3 | ChatSidebar + 详情页组装 | T11.2 | **Paused** |
| T12.1 | 双栏预览 DualPanePreview | T11.3, T9.3 | **Paused** |
| T12.2 | 合规面板 + 定稿/导出 UI | T12.1, T8.3 | **Paused** |
| T12.3 | 知识库页 KnowledgeBrowser | T10.2, T4.3 | **Paused** |
| T12.4 | E2E 主路径手测 + README 验收清单 | T12.2, T12.3 | **Paused** |

> **说明：** T8.3 依赖 T9.3（finalize 要求已有 `html_snapshot`）。可先完成 T9.1–T9.3，再回到 T8.3；或先实现 T8.1–T8.2，T8.3 排在 T9.3 之后。  
> **Paused：** T10–T12 恢复条件见设计规格 §16.4。

---

## Wave A — 脚手架与标签基础

### T1.1: Compose（Postgres）+ 本地模型 env 占位

- **依赖：** —
- **Files:** Create `docker-compose.yml`, `.env.example`；可选占位目录说明（不强制启用 litellm）

- [ ] 编写 `docker-compose.yml`（**仅** `db` Postgres 16；**不**在本期启动 litellm 服务）
- [ ] 编写 `.env.example`：数据库 URL + 本地模型 `PM_AI_GATEWAY_MODE` / `PM_AI_GATEWAY_BASE_URL` / `PM_AI_GATEWAY_API_KEY` / `PM_AI_GATEWAY_MODEL` 占位说明
- [ ] 本地可起：`docker compose up -d db`
- [ ] （可选）在 README 或注释标明：`litellm/` 配置与 compose 服务 **后续再加**

**完成标准：** `docker compose config` 解析通过；`.env.example` 含本地模型配置项说明。

**预期改动点（Review 核对）：**

| 路径 | 改动说明 |
|------|----------|
| `docker-compose.yml` | 新增 db 服务与 volume |
| `.env.example` | 本地 DB + 模型直连占位（无真实密钥） |

**建议 commit：** `chore: add postgres compose and local AI env example`

---

### T1.2: API 工程骨架（config / db）

- **依赖：** T1.1
- **Files:** Create `api/pyproject.toml`, `api/app/__init__.py`, `api/app/config.py`, `api/app/db.py`

- [ ] `pyproject.toml`：FastAPI、uvicorn、SQLAlchemy、pytest、httpx 等依赖
- [ ] `Settings` / `get_settings()`（数据库 URL + **本地** AI gateway base/key/model/mode）
- [ ] `get_db()` Session 依赖

**完成标准：** `cd api && pip install -e ".[dev]"` 成功。

**预期改动点：**

| 路径 | 改动说明 |
|------|----------|
| `api/pyproject.toml` | 新增 API 包与依赖 |
| `api/app/__init__.py` | 包初始化 |
| `api/app/config.py` | Settings（含本地模型配置项） |
| `api/app/db.py` | Engine / Session / Base |

**建议 commit：** `chore: scaffold FastAPI config and database session`

---

### T1.3: Health 端点 + 单测

- **依赖：** T1.2
- **Files:** Create `api/app/main.py`, `api/tests/test_health.py`；可选更新根 `README.md` 启动说明

- [ ] 写失败测试 `test_health`
- [ ] 实现 `GET /health` → `{"status":"ok"}`
- [ ] `pytest tests/test_health.py -v` PASS
- [ ] Commit

**完成标准：** health 单测 PASS。

**预期改动点：**

| 路径 | 改动说明 |
|------|----------|
| `api/app/main.py` | FastAPI app + `/health` |
| `api/tests/test_health.py` | 健康检查测试 |
| `README.md` | （若触及）补充本地启动占位 |

**建议 commit：** `chore: scaffold FastAPI health endpoint and compose`

---

### T2.1: BizLine 模型与种子数据

- **依赖：** T1.3
- **Files:** Create `api/app/models/biz_line.py`, `api/app/models/__init__.py`, `api/tests/conftest.py`（先含 seed）

- [ ] `BizLine` / `UserBizLine` 模型
- [ ] `conftest`：`Base.metadata.create_all` + 种子正式 8 标签 + `u1` 授权（至少 `financial_product` + `fund_advisory`）

**完成标准：** fixture 可在测试中创建 8 条 `BizLine`。

**预期改动点：**

| 路径 | 改动说明 |
|------|----------|
| `api/app/models/biz_line.py` | 标签与用户授权表 |
| `api/app/models/__init__.py` | 导出模型 |
| `api/tests/conftest.py` | 测试 DB + `seed_lines` |

**建议 commit：** `feat: add biz-line models and test seed for 8 tags`

---

### T2.2: 用户标签依赖（deps）

- **依赖：** T2.1
- **Files:** Create `api/app/deps.py`

- [ ] `get_user_id`（`X-User-Id`）
- [ ] `get_accessible_tag_ids`
- [ ] `assert_tags_accessible`

**完成标准：** 单元或在后续 API 测试中可注入；本任务至少保证模块可 import。

**预期改动点：**

| 路径 | 改动说明 |
|------|----------|
| `api/app/deps.py` | 用户与标签访问依赖 |

**建议 commit：** `feat: add user and accessible-tag FastAPI dependencies`

---

### T2.3: 标签列表 / accessible-tags API

- **依赖：** T2.2
- **Files:** Create `api/app/schemas/biz_line.py`, `api/app/api/biz_lines.py`, `api/app/api/me.py`, `api/tests/test_biz_lines.py`；Modify `api/app/main.py`

- [ ] 失败测试：`test_list_biz_lines` / `test_accessible_tags`
- [ ] 实现 `GET /biz-lines`、`GET /me/accessible-tags`（**无** `/me/context`）
- [ ] pytest PASS → Commit

**完成标准：** `pytest tests/test_biz_lines.py -v` PASS。

**预期改动点：**

| 路径 | 改动说明 |
|------|----------|
| `api/app/schemas/biz_line.py` | 响应 Schema |
| `api/app/api/biz_lines.py` | 标签列表路由 |
| `api/app/api/me.py` | accessible-tags |
| `api/app/main.py` | 注册路由 |
| `api/tests/test_biz_lines.py` | API 测试 |

**建议 commit：** `feat: add biz-line tag dictionary and accessible-tags API`

---

## Wave B — 需求池与知识库

### T3.1: Requirement / Document 模型与 Schema

- **依赖：** T2.3
- **Files:** Create `api/app/models/requirement.py`, `api/app/models/document.py`, `api/app/schemas/requirement.py`

- [ ] Requirement（多标签关联）、Document / DocumentVersion 字段对齐设计规格 §10
- [ ] Pydantic 创建/更新/列表 Schema（含 `biz_line_tag_ids`）

**完成标准：** 模型可 `create_all`；Schema 可实例化。

**预期改动点：**

| 路径 | 改动说明 |
|------|----------|
| `api/app/models/requirement.py` | 需求与标签关联 |
| `api/app/models/document.py` | 文档版本（source / html_snapshot） |
| `api/app/schemas/requirement.py` | API Schema |

**建议 commit：** `feat: add requirement and document models and schemas`

---

### T3.2: 需求服务（CRUD + 状态机）

- **依赖：** T3.1
- **Files:** Create `api/app/services/requirements.py`

- [ ] 创建（校验标签 ⊆ accessible）、列表（可按 tag 筛）、更新
- [ ] 状态迁移：`draft → guiding → prd_preview → finalized`（非法迁移拒绝）
- [ ] 无标签创建 → 拒绝

**完成标准：** 纯服务层单测或可被 API 测试直接调用（本任务可先无 HTTP）。

**预期改动点：**

| 路径 | 改动说明 |
|------|----------|
| `api/app/services/requirements.py` | CRUD + 状态机 |

**建议 commit：** `feat: add requirement service with multi-tag CRUD and status machine`

---

### T3.3: 需求池 HTTP API + 单测

- **依赖：** T3.2
- **Files:** Create `api/app/api/requirements.py`, `api/tests/test_requirements.py`；Modify `main.py`

- [ ] 失败测试覆盖：创建双标签、无权限标签 403、状态列表
- [ ] 实现路由并注册
- [ ] pytest PASS → Commit

**完成标准：** `pytest tests/test_requirements.py -v` PASS。

**预期改动点：**

| 路径 | 改动说明 |
|------|----------|
| `api/app/api/requirements.py` | 需求池路由 |
| `api/tests/test_requirements.py` | API 测试 |
| `api/app/main.py` | 注册路由 |

**建议 commit：** `feat: expose requirement pool CRUD APIs`

---

### T4.1: 知识库模型

- **依赖：** T3.3
- **Files:** Create `api/app/models/knowledge.py`, `api/app/schemas/knowledge.py`；Modify models `__init__`

- [ ] `KnowledgeSpace`（`public|bizLineTagged`）、`KnowledgeDoc`、标签关联、发布状态
- [ ] Schema：上传/列表/发布

**完成标准：** 表可创建；种子可插入 public + 打标文档。

**预期改动点：**

| 路径 | 改动说明 |
|------|----------|
| `api/app/models/knowledge.py` | 知识库表结构 |
| `api/app/schemas/knowledge.py` | 知识库 Schema |
| `api/app/models/__init__.py` | 导出 |

**建议 commit：** `feat: add knowledge space and document models`

---

### T4.2: 严格标签检索 + RetrievalLog

- **依赖：** T4.1
- **Files:** Create `api/app/knowledge/retrieve.py`, `api/app/models/audit.py`（若 RetrievalLog 独立）；Create `api/tests/test_retrieve.py`

- [ ] 过滤：`(public) OR (doc.tags ∩ selected ≠ ∅)`；仅已发布
- [ ] 禁止召回未选标签私有语料的断言测试
- [ ] 写 `RetrievalLog`（selected_tag_ids / hit_doc_ids）

**完成标准：** `pytest tests/test_retrieve.py -v` PASS。

**预期改动点：**

| 路径 | 改动说明 |
|------|----------|
| `api/app/knowledge/retrieve.py` | 严格标签检索 |
| `api/app/models/audit.py` | RetrievalLog（若本任务新增） |
| `api/tests/test_retrieve.py` | 串料防护测试 |

**建议 commit：** `feat: enforce tag-scoped knowledge retrieval with audit log`

---

### T4.3: 知识库 HTTP API + 单测

- **依赖：** T4.2
- **Files:** Create `api/app/api/knowledge.py`, `api/tests/test_knowledge_api.py`；Modify `main.py`

- [ ] 上传 / 打标 / 发布 / 列表筛选
- [ ] pytest PASS → Commit

**完成标准：** 知识库 API 测试 PASS。

**预期改动点：**

| 路径 | 改动说明 |
|------|----------|
| `api/app/api/knowledge.py` | 知识库路由 |
| `api/tests/test_knowledge_api.py` | API 测试 |
| `api/app/main.py` | 注册路由 |

**建议 commit：** `feat: expose knowledge upload publish and list APIs`

---

## Wave C — Spec、引导 Agent、Guide API

### T5.1: RequirementSpec Schema

- **依赖：** T3.3
- **Files:** Create `api/app/schemas/requirement_spec.py`

- [ ] 章节、字段、`REQ-xxx`、openQuestions、N/A 标记等与设计对齐
- [ ] 可序列化进 `DocumentVersion.source`

**完成标准：** Schema 单测或 import + 构造样例通过。

**预期改动点：**

| 路径 | 改动说明 |
|------|----------|
| `api/app/schemas/requirement_spec.py` | RequirementSpec 结构 |

**建议 commit：** `feat: define RequirementSpec pydantic schema`

---

### T5.2: 完备度门禁服务 + 单测

- **依赖：** T5.1
- **Files:** Create `api/app/services/completeness.py`, `api/tests/test_completeness.py`

- [ ] `ready_for_prototype`、blockers 列表
- [ ] 未确认 openQuestions → 不可生成原型
- [ ] N/A 字段不阻断
- [ ] pytest PASS → Commit

**完成标准：** `pytest tests/test_completeness.py -v` PASS。

**预期改动点：**

| 路径 | 改动说明 |
|------|----------|
| `api/app/services/completeness.py` | 完备度计算 |
| `api/tests/test_completeness.py` | 门禁测试 |

**建议 commit：** `feat: add completeness gate for prototype generation`

---

### T6.1: Guide / Compliance Prompt 模板

- **依赖：** T1.3
- **Files:** Create `services/ai_engine/prompts/guide_bootstrap.yaml`, `guide_turn.yaml`, `guide_suggest.yaml`, `compliance_check.yaml`

- [ ] 四个 yaml 模板就位（禁止写进 Python 业务硬编码）
- [ ] 含输入变量占位说明

**完成标准：** 文件存在且可被后续 loader 读取。

**预期改动点：**

| 路径 | 改动说明 |
|------|----------|
| `services/ai_engine/prompts/*.yaml` | 外置 Prompt |

**建议 commit：** `chore: add guide and compliance prompt templates`

---

### T6.2: AiGatewayAdapter（stub + 本地直连）

- **依赖：** T6.1
- **Files:** Create `api/app/agents/gateway.py`, `api/tests/test_gateway.py`

- [ ] Adapter 统一出站：`POST {base_url}/v1/chat/completions`（OpenAI 兼容）；`base_url` / `api_key` / `model` 来自 Settings/env
- [ ] `PM_AI_GATEWAY_MODE=stub` 返回确定性 JSON（CI / 默认可测）
- [ ] `mode=live` 走本地配置的兼容端点；**本期不依赖 LiteLLM 进程**
- [ ] 代码注释或配置说明：后续切 LiteLLM 时只改 `base_url`（及鉴权）
- [ ] pytest PASS

**完成标准：** stub 模式单测 PASS；live 路径可通过 env 指向任意 OpenAI 兼容端点；业务侧无散落厂商 SDK。

**预期改动点：**

| 路径 | 改动说明 |
|------|----------|
| `api/app/agents/gateway.py` | AiGatewayAdapter（stub + 本地直连） |
| `api/tests/test_gateway.py` | stub / 协议测试 |
| `api/app/config.py` | （若需）gateway 配置项 |

**建议 commit：** `feat: add AiGatewayAdapter with stub and local OpenAI-compatible mode`

---

### T6.3: GuideAgent + 单测

- **依赖：** T6.2, T5.1
- **Files:** Create `api/app/agents/guide.py`, `api/tests/test_guide_agent.py`

- [ ] bootstrap / turn / suggest 结构化输出（对齐 Spec）
- [ ] stub 路径可驱动后续 API
- [ ] pytest PASS → Commit

**完成标准：** `pytest tests/test_guide_agent.py -v` PASS。

**预期改动点：**

| 路径 | 改动说明 |
|------|----------|
| `api/app/agents/guide.py` | GuideAgent |
| `api/tests/test_guide_agent.py` | Agent 测试 |

**建议 commit：** `feat: add GuideAgent with stub mode`

---

### T7.1: Guide bootstrap / turn / suggest API

- **依赖：** T6.3, T4.2, T5.2
- **Files:** Create `api/app/api/guide.py`；Modify `main.py`, `services/requirements.py`（→ guiding）

- [ ] `POST .../guide/bootstrap|turn|suggest`
- [ ] 无标签 → 400；bootstrap 前 retrieve
- [ ] 持久化 `DocumentVersion.source`；重算 completeness

**完成标准：** 相关 API 测试中 bootstrap/turn 段 PASS（可与 T7.2 同文件分步）。

**预期改动点：**

| 路径 | 改动说明 |
|------|----------|
| `api/app/api/guide.py` | 引导路由 |
| `api/app/services/requirements.py` | 状态 → guiding |
| `api/app/main.py` | 注册 |
| `api/tests/test_guide_api.py` | （本任务或 T7.2 创建）部分用例 |

**建议 commit：** `feat: expose guide bootstrap turn and suggest APIs`

---

### T7.2: Spec GET/PATCH + 引导状态写回

- **依赖：** T7.1
- **Files:** Modify `api/app/api/requirements.py`；完善 `api/tests/test_guide_api.py`

- [ ] `GET/PATCH /requirements/{id}/spec`
- [ ] 确认 openQuestions / N/A；`finalized` 拒绝 PATCH
- [ ] pytest 全绿 → Commit

**完成标准：** `pytest tests/test_guide_api.py -v` PASS。

**预期改动点：**

| 路径 | 改动说明 |
|------|----------|
| `api/app/api/requirements.py` | Spec GET/PATCH |
| `api/tests/test_guide_api.py` | 引导与 Spec 测试 |

**建议 commit：** `feat: add requirement spec get and patch with completeness`

---

## Wave D — 原型渲染与合规定稿

### T9.1: PrototypeModel 构建

- **依赖：** T5.2
- **Files:** Create `api/app/schemas/prototype.py`, `api/app/render/prototype_model.py`, 部分 `api/tests/test_render_dual_pane.py`

- [ ] `build_prototype_model(spec)` 确定性映射；`unmapped_req_ids`
- [ ] 单测：样例 Spec 产出含 `REQ-001` 的 widgets

**完成标准：** PrototypeModel 构建测试 PASS。

**预期改动点：**

| 路径 | 改动说明 |
|------|----------|
| `api/app/schemas/prototype.py` | Widget/Page/Model |
| `api/app/render/prototype_model.py` | 构建逻辑 |
| `api/tests/test_render_dual_pane.py` | 构建相关断言 |

**建议 commit：** `feat: build mid-fi PrototypeModel from RequirementSpec`

---

### T9.2: Jinja 双栏模板 + sanitize

- **依赖：** T9.1
- **Files:** Create `api/app/render/html.py`, `sanitize.py`, `templates/dual_pane.html.j2`, `prototype_page.html.j2`

- [ ] `render_dual_pane` 含左右栏与双向 `data-req-id` / `id`
- [ ] `sanitize_html` 去事件属性与外部 script
- [ ] 渲染测试 PASS

**完成标准：** 双栏 HTML 与消毒断言 PASS。

**预期改动点：**

| 路径 | 改动说明 |
|------|----------|
| `api/app/render/html.py` | 渲染入口 |
| `api/app/render/sanitize.py` | bleach 消毒 |
| `api/app/render/templates/*.j2` | 受信模板 |
| `api/tests/test_render_dual_pane.py` | HTML/消毒断言 |

**建议 commit：** `feat: render dual-pane PRD HTML with sanitizer`

---

### T9.3: 原型生成 / 预览 / 导出 API

- **依赖：** T9.2
- **Files:** Create `api/app/api/prototype.py`；Modify `main.py`；补全测试

- [ ] `POST .../prototype/generate`：未就绪 → 400；成功写 `html_snapshot`，状态 → `prd_preview`
- [ ] `GET .../prd/preview`、`GET .../export.html`
- [ ] pytest PASS → Commit

**完成标准：** `pytest tests/test_render_dual_pane.py -v`（含 API）PASS。

**预期改动点：**

| 路径 | 改动说明 |
|------|----------|
| `api/app/api/prototype.py` | 生成/预览/导出 |
| `api/app/main.py` | 注册 |
| `api/tests/test_render_dual_pane.py` | generate 拒绝不完整等 |

**建议 commit：** `feat: expose prototype generate preview and export APIs`

---

### T8.1: 合规模型 + merge 合并逻辑

- **依赖：** T5.2
- **Files:** Create `api/app/models/compliance.py`, `api/app/schemas/compliance.py`, `api/app/compliance/merge.py`, `api/tests/test_compliance_merge.py`

- [ ] 同 `clause_id` 取最高严重级 `block > warn > info`
- [ ] pytest PASS

**完成标准：** `pytest tests/test_compliance_merge.py -v` PASS。

**预期改动点：**

| 路径 | 改动说明 |
|------|----------|
| `api/app/models/compliance.py` | 检查单/运行结果模型 |
| `api/app/schemas/compliance.py` | Schema |
| `api/app/compliance/merge.py` | 多标签合并 |
| `api/tests/test_compliance_merge.py` | 合并单测 |

**建议 commit：** `feat: add compliance models and multi-tag merge`

---

### T8.2: ComplianceAgent(stub) + run API

- **依赖：** T8.1, T6.2
- **Files:** Create `api/app/agents/compliance.py`, `api/app/api/compliance.py`；Modify `main.py`

- [ ] stub 按标签产出结果；run 合并后落库
- [ ] `POST /requirements/{id}/compliance/run`

**完成标准：** run API 冒烟测试 PASS。

**预期改动点：**

| 路径 | 改动说明 |
|------|----------|
| `api/app/agents/compliance.py` | ComplianceAgent |
| `api/app/api/compliance.py` | run 路由 |
| `api/app/main.py` | 注册 |
| `services/ai_engine/prompts/compliance_check.yaml` | （若此前未引用则确认） |

**建议 commit：** `feat: add compliance agent stub and run API`

---

### T8.3: Finalize 定稿门禁 + 单测

- **依赖：** T8.2, **T9.3**
- **Files:** Create `api/app/services/finalize.py`, `api/tests/test_finalize.py`

- [ ] 有未处理 `block` → 409
- [ ] 无 `html_snapshot` → 拒绝
- [ ] 成功：requirement → `finalized`，document → `confirmed`
- [ ] pytest PASS → Commit

**完成标准：** `pytest tests/test_finalize.py -v` PASS。

**预期改动点：**

| 路径 | 改动说明 |
|------|----------|
| `api/app/services/finalize.py` | 定稿门禁 |
| `api/app/api/requirements.py` 或 `compliance.py` | `POST .../finalize` 挂载处 |
| `api/tests/test_finalize.py` | 409 / 成功路径 |

**建议 commit：** `feat: gate finalize on compliance blocks and html snapshot`

---

## Wave E — 前端工作台（Paused — 待 UI 定稿）

> **门控：** 见设计规格 §16.4。未恢复前禁止实现本节。

### T10.1: Next.js + Tailwind + shadcn 脚手架

- **依赖：** T1.3
- **Files:** Create `web/package.json`, `tsconfig`, `next.config`, `tailwind`, `src/app/layout.tsx`, `page.tsx`；基础 shadcn button/input

- [ ] `npm install` / `npm run dev` 可起
- [ ] TypeScript strict；无 `any`

**完成标准：** 浏览器打开首页无报错。

**预期改动点：**

| 路径 | 改动说明 |
|------|----------|
| `web/**` | Next.js 15 脚手架与基础 UI |

**建议 commit：** `chore: scaffold Next.js workbench with Tailwind and shadcn`

---

### T10.2: 前端 types + api client（需求/标签）

- **依赖：** T10.1, T3.3
- **Files:** Create `web/src/lib/types.ts`, `web/src/lib/api.ts`

- [ ] 字段命名与后端约定固定（snake_case 或统一转换）
- [ ] `getAccessibleTags` / `listRequirements` / `createRequirement`

**完成标准：** 在浏览器 console 或临时调用可拉到标签列表（需 API 已起）。

**预期改动点：**

| 路径 | 改动说明 |
|------|----------|
| `web/src/lib/types.ts` | 契约类型 |
| `web/src/lib/api.ts` | fetch 封装 |

**建议 commit：** `feat: add web API client for tags and requirements`

---

### T10.3: TagFilter + 需求列表页

- **依赖：** T10.2
- **Files:** Create `tag-filter.tsx`, `requirement-table.tsx`, `requirements/page.tsx`

- [ ] 多选标签创建需求；表格展示状态
- [ ] 手测：创建双标签需求
- [ ] Commit

**完成标准：** UI 可创建并列出需求。

**预期改动点：**

| 路径 | 改动说明 |
|------|----------|
| `web/src/components/tag-filter.tsx` | 标签多选 |
| `web/src/components/requirement-table.tsx` | 列表 |
| `web/src/app/requirements/page.tsx` | 需求池页 |

**建议 commit：** `feat: add tag filter and requirement list page`

---

### T11.1: 引导入口 EntryPanel

- **依赖：** T10.3, T7.2
- **Files:** Create `guided-workspace/entry-panel.tsx`；扩展 `api.ts`（bootstrap）

- [ ] textarea + 文件上传；无标签禁用并提示
- [ ] 调用 bootstrap

**完成标准：** 手测可从入口触发 bootstrap（stub）。

**预期改动点：**

| 路径 | 改动说明 |
|------|----------|
| `web/src/components/guided-workspace/entry-panel.tsx` | 入口 |
| `web/src/lib/api.ts` | bootstrap 方法 |

**建议 commit：** `feat: add guided workspace entry panel`

---

### T11.2: Wizard + ConfirmCard + CompletenessBar

- **依赖：** T11.1
- **Files:** Create `wizard-panel.tsx`, `confirm-card.tsx`, `completeness-bar.tsx`；扩展 `api.ts`（patch/suggest）

- [ ] 字段编辑 / N/A / 确认卡
- [ ] 完备度展示；`ready_for_prototype` 驱动按钮态

**完成标准：** 确认问题后完备度更新可见。

**预期改动点：**

| 路径 | 改动说明 |
|------|----------|
| `web/src/components/guided-workspace/wizard-panel.tsx` | 向导 |
| `web/src/components/guided-workspace/confirm-card.tsx` | 确认卡 |
| `web/src/components/guided-workspace/completeness-bar.tsx` | 完备度 |
| `web/src/lib/api.ts` | patch / suggest |

**建议 commit：** `feat: add wizard confirm card and completeness bar`

---

### T11.3: ChatSidebar + 详情页组装

- **依赖：** T11.2
- **Files:** Create `chat-sidebar.tsx`, `requirements/[id]/page.tsx`

- [ ] turn 对话侧栏
- [ ] 页面组装；单文件 < 500 行
- [ ] 手测：bootstrap → 确认 → 门禁亮起 → Commit

**完成标准：** stub 引导主路径在 UI 可走通至「可生成原型」。

**预期改动点：**

| 路径 | 改动说明 |
|------|----------|
| `web/src/components/guided-workspace/chat-sidebar.tsx` | 对话 |
| `web/src/app/requirements/[id]/page.tsx` | 工作区页 |
| `web/src/lib/api.ts` | turn 等方法 |

**建议 commit：** `feat: assemble guided workspace page with chat sidebar`

---

### T12.1: 双栏预览 DualPanePreview

- **依赖：** T11.3, T9.3
- **Files:** Create `dual-pane-preview.tsx`；扩展 `api.ts`

- [ ] iframe `srcDoc`；重新生成 / 导出入口

**完成标准：** 完备度通过后可预览 HTML。

**预期改动点：**

| 路径 | 改动说明 |
|------|----------|
| `web/src/components/dual-pane-preview.tsx` | 预览 |
| `web/src/lib/api.ts` | generate/preview/export |
| `web/src/app/requirements/[id]/page.tsx` | 挂载预览 |

**建议 commit：** `feat: add dual-pane PRD preview component`

---

### T12.2: 合规面板 + 定稿/导出 UI

- **依赖：** T12.1, T8.3
- **Files:** Create `compliance-panel.tsx`；修改详情页

- [ ] 跑预检；展示 block/warn；有 block 禁用定稿
- [ ] 定稿成功可下载 HTML

**完成标准：** 阻断态与定稿态手测通过。

**预期改动点：**

| 路径 | 改动说明 |
|------|----------|
| `web/src/components/compliance-panel.tsx` | 合规 UI |
| `web/src/app/requirements/[id]/page.tsx` | 定稿按钮联动 |
| `web/src/lib/api.ts` | compliance/finalize |

**建议 commit：** `feat: add compliance panel and finalize export UI`

---

### T12.3: 知识库页 KnowledgeBrowser

- **依赖：** T10.2, T4.3
- **Files:** Create `knowledge-browser.tsx`, `knowledge/page.tsx`

- [ ] 上传 / 发布 / 打标；按标签筛列表

**完成标准：** 手测上传并发布带标签文档。

**预期改动点：**

| 路径 | 改动说明 |
|------|----------|
| `web/src/components/knowledge-browser.tsx` | 知识库 UI |
| `web/src/app/knowledge/page.tsx` | 知识库页 |
| `web/src/lib/api.ts` | knowledge 方法 |

**建议 commit：** `feat: add knowledge browser page`

---

### T12.4: E2E 主路径手测 + README 验收清单

- **依赖：** T12.2, T12.3
- **Files:** Modify `README.md`（验收对齐设计 §14.2）

- [ ] 端到端：双标签需求 → 引导 → 原型 → 合规 → 定稿 → 下载 HTML（REQ 互跳）
- [ ] README 补充/对齐验收清单
- [ ] Commit

**完成标准：** P0 主路径手测通过；README 含验收条目。

**预期改动点：**

| 路径 | 改动说明 |
|------|----------|
| `README.md` | 验收清单 / 快速开始（若脚手架已齐） |
| （无代码则写「无业务代码，仅文档」） | |

**建议 commit：** `docs: align README with P0 acceptance checklist`

---

## 执行建议

1. 从 **T1.1** 起，一次只做一个微任务。
2. 完成后按「任务交付模板」输出改动说明，**停住等待人工审核与测试**。
3. 人工回复 Pass / 允许继续后，再开下一项；Fail 则先修本项。
4. Wave E 仅在设计规格 §16.4 条件满足后开启。
5. LiteLLM：Active 阶段不阻塞；本地模型可用后再联调 live；Proxy 配置单独立项。
