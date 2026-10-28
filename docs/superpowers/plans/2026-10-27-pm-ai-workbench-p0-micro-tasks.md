# PM AI 工作台 P0 — 微任务拆解与 Review 清单

> **For agentic workers:** 按本文件**微任务序号**逐个执行；每完成一项必须跑完「完成标准」并填写 **Review**，再进入下一项。实现细节（完整代码片段）以母计划为准：[`2026-10-23-pm-ai-workbench-p0-revision.md`](./2026-10-23-pm-ai-workbench-p0-revision.md)。设计规格：[`../specs/2026-10-23-pm-ai-workbench-p0-revision-design.md`](../specs/2026-10-23-pm-ai-workbench-p0-revision-design.md)。

**Goal:** 将母计划 Task 1–12 拆成可独立交付、可 Review、可列出改动点的小任务，便于 Subagent / 人工分批验收。

**执行策略（2026-10-28）：** 产品 UI / 原型未定稿，采用 [API-First](../specs/2026-10-28-p0-api-first-design.md)：先完成 **T1–T9、T8.3**；**T10–T12（Wave E）Paused**，待 UI 确认后再开。Agent 不得在恢复条件满足前实现 Wave E。

**规则：**

1. 严格按依赖顺序；未 Review 通过不得开始下一项。
2. 每个微任务结束必须：**测试/手测通过 → 填写改动点 → 单独 commit**（Conventional Commits）。
3. Review 时核对「预期改动点」：多改了要说明原因；少改了视为未完成。
4. 禁止按已废止的 `2026-10-21` 旧计划实现。
5. 本期 Active 终点为 T9.3 + T8.3；无 UI E2E，用 pytest / HTTP 验收主路径。

---

## Review 模板（每项任务复制填写）

```markdown
### Review: Txx.y — <标题>

- 执行者 / 日期：
- 验证命令与结果：（粘贴关键输出或手测结论）
- 改动点：
  - [ ] `path` — 做什么
- 越界改动：（无则写「无」）
- 风险 / 后续：（可选）
- 结论：Pass / Fail（Fail 原因）
```

---

## 总览

| 微任务 | 标题 | 依赖 | 母任务 | 状态 |
|--------|------|------|--------|------|
| T1.1 | Compose + LiteLLM 配置 | — | T1 | Active |
| T1.2 | API 工程骨架（config/db） | T1.1 | T1 | Active |
| T1.3 | Health 端点 + 单测 | T1.2 | T1 | Active |
| T2.1 | BizLine 模型与种子数据 | T1.3 | T2 | Active |
| T2.2 | 用户标签依赖（deps） | T2.1 | T2 | Active |
| T2.3 | 标签列表 / accessible-tags API | T2.2 | T2 | Active |
| T3.1 | Requirement / Document 模型与 Schema | T2.3 | T3 | Active |
| T3.2 | 需求服务（CRUD + 状态机） | T3.1 | T3 | Active |
| T3.3 | 需求池 HTTP API + 单测 | T3.2 | T3 | Active |
| T4.1 | 知识库模型 | T3.3 | T4 | Active |
| T4.2 | 严格标签检索 + RetrievalLog | T4.1 | T4 | Active |
| T4.3 | 知识库 HTTP API + 单测 | T4.2 | T4 | Active |
| T5.1 | RequirementSpec Schema | T3.3 | T5 | Active |
| T5.2 | 完备度门禁服务 + 单测 | T5.1 | T5 | Active |
| T6.1 | Guide / Compliance Prompt 模板 | T1.3 | T6 | Active |
| T6.2 | AiGatewayAdapter（含 stub） | T6.1 | T6 | Active |
| T6.3 | GuideAgent + 单测 | T6.2, T5.1 | T6 | Active |
| T7.1 | Guide bootstrap/turn/suggest API | T6.3, T4.2, T5.2 | T7 | Active |
| T7.2 | Spec GET/PATCH + 引导状态写回 | T7.1 | T7 | Active |
| T8.1 | 合规模型 + merge 合并逻辑 | T5.2 | T8 | Active |
| T8.2 | ComplianceAgent(stub) + run API | T8.1, T6.2 | T8 | Active |
| T8.3 | Finalize 定稿门禁 + 单测 | T8.2, T9.3 | T8 | Active |
| T9.1 | PrototypeModel 构建 | T5.2 | T9 | Active |
| T9.2 | Jinja 双栏模板 + sanitize | T9.1 | T9 | Active |
| T9.3 | 原型生成 / 预览 / 导出 API | T9.2 | T9 | Active |
| T10.1 | Next.js + Tailwind + shadcn 脚手架 | T1.3 | T10 | **Paused** |
| T10.2 | 前端 types + api client（需求/标签） | T10.1, T3.3 | T10 | **Paused** |
| T10.3 | TagFilter + 需求列表页 | T10.2 | T10 | **Paused** |
| T11.1 | 引导入口 EntryPanel | T10.3, T7.2 | T11 | **Paused** |
| T11.2 | Wizard + ConfirmCard + CompletenessBar | T11.1 | T11 | **Paused** |
| T11.3 | ChatSidebar + 详情页组装 | T11.2 | T11 | **Paused** |
| T12.1 | 双栏预览 DualPanePreview | T11.3, T9.3 | T12 | **Paused** |
| T12.2 | 合规面板 + 定稿/导出 UI | T12.1, T8.3 | T12 | **Paused** |
| T12.3 | 知识库页 KnowledgeBrowser | T10.2, T4.3 | T12 | **Paused** |
| T12.4 | E2E 主路径手测 + README 验收清单 | T12.2, T12.3 | T12 | **Paused** |

> **说明：** T8.3 依赖 T9.3（finalize 要求已有 `html_snapshot`）。可先完成 T9.1–T9.3，再回到 T8.3；或先实现 T8.1–T8.2，T8.3 排在 T9.3 之后。  
> **Paused：** T10–T12 见 [`2026-10-28-p0-api-first-design.md`](../specs/2026-10-28-p0-api-first-design.md)。

---

## Wave A — 脚手架与标签基础

### T1.1: Compose + LiteLLM 配置

- **母计划：** Task 1 Step 3（compose / litellm 段）
- **依赖：** —
- **Files:** Create `docker-compose.yml`, `litellm/config.yaml`

- [ ] 编写 `docker-compose.yml`（`db` Postgres 16 + `litellm`）
- [ ] 编写 `litellm/config.yaml`（至少 `deepseek-chat` 路由；Key 仅环境变量）
- [ ] 本地可起：`docker compose up -d db`（LiteLLM 可稍后）

**完成标准：** compose 文件可被 `docker compose config` 解析通过。

**预期改动点（Review 核对）：**

| 路径 | 改动说明 |
|------|----------|
| `docker-compose.yml` | 新增 db / litellm 服务与 volume |
| `litellm/config.yaml` | 新增模型路由配置 |

**建议 commit：** `chore: add docker compose and litellm config`

---

### T1.2: API 工程骨架（config / db）

- **母计划：** Task 1 Step 3（pyproject / config / db）
- **依赖：** T1.1
- **Files:** Create `api/pyproject.toml`, `api/app/__init__.py`, `api/app/config.py`, `api/app/db.py`

- [ ] `pyproject.toml`：FastAPI、uvicorn、SQLAlchemy、pytest、httpx 等依赖
- [ ] `Settings` / `get_settings()`（数据库 URL、LiteLLM base/key）
- [ ] `get_db()` Session 依赖

**完成标准：** `cd api && pip install -e ".[dev]"` 成功。

**预期改动点：**

| 路径 | 改动说明 |
|------|----------|
| `api/pyproject.toml` | 新增 API 包与依赖 |
| `api/app/__init__.py` | 包初始化 |
| `api/app/config.py` | Settings |
| `api/app/db.py` | Engine / Session / Base |

**建议 commit：** `chore: scaffold FastAPI config and database session`

---

### T1.3: Health 端点 + 单测

- **母计划：** Task 1 Step 1–5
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

- **母计划：** Task 2 Step 3（models + conftest seed）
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

- **母计划：** Task 2 Step 3（deps 段）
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

- **母计划：** Task 2 Step 1–5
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

- **母计划：** Task 3 Interfaces / models
- **依赖：** T2.3
- **Files:** Create `api/app/models/requirement.py`, `api/app/models/document.py`, `api/app/schemas/requirement.py`

- [ ] Requirement（多标签关联）、Document / DocumentVersion 字段对齐设计 §10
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

- **母计划：** Task 3 service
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

- **母计划：** Task 3 Step 1–5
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

- **母计划：** Task 4 models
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

- **母计划：** Task 4 retrieve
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

- **母计划：** Task 4 API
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

- **母计划：** Task 5 schemas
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

- **母计划：** Task 5 completeness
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

- **母计划：** Task 6 prompts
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

### T6.2: AiGatewayAdapter（含 stub）

- **母计划：** Task 6 gateway
- **依赖：** T6.1
- **Files:** Create `api/app/agents/gateway.py`, `api/tests/test_gateway.py`

- [ ] 仅请求 LiteLLM `/v1/chat/completions`
- [ ] `AI_GATEWAY_MODE=stub` 返回确定性 JSON
- [ ] pytest PASS

**完成标准：** stub 模式单测 PASS；无厂商 SDK import。

**预期改动点：**

| 路径 | 改动说明 |
|------|----------|
| `api/app/agents/gateway.py` | AiGatewayAdapter |
| `api/tests/test_gateway.py` | stub / 协议测试 |
| `api/app/config.py` | （若需）gateway 配置项 |

**建议 commit：** `feat: add AiGatewayAdapter with litellm and stub mode`

---

### T6.3: GuideAgent + 单测

- **母计划：** Task 6 guide agent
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

- **母计划：** Task 7 guide routes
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

- **母计划：** Task 7 spec patch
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

- **母计划：** Task 9 PrototypeModel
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

- **母计划：** Task 9 templates / sanitize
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

- **母计划：** Task 9 API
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

- **母计划：** Task 8 merge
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

- **母计划：** Task 8 agent + run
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

- **母计划：** Task 8 finalize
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

> **门控：** 见 [`2026-10-28-p0-api-first-design.md`](../specs/2026-10-28-p0-api-first-design.md) §7。未恢复前禁止实现本节。

### T10.1: Next.js + Tailwind + shadcn 脚手架

- **母计划：** Task 10 Step 1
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

- **母计划：** Task 10 Step 2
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

- **母计划：** Task 10 Step 3–5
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

- **母计划：** Task 11 Step 1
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

- **母计划：** Task 11 Step 2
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

- **母计划：** Task 11 Step 3–6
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

- **母计划：** Task 12 Step 1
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

- **母计划：** Task 12 Step 2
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

- **母计划：** Task 12 Step 3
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

- **母计划：** Task 12 Step 4–6
- **依赖：** T12.2, T12.3
- **Files:** Modify `README.md`（验收对齐设计 §14.2）

- [ ] 端到端：双标签需求 → 引导 → 原型 → 合规 → 定稿 → 下载 HTML（REQ 互跳）
- [ ] README 补充/对齐验收清单
- [ ] 将本文件中已完成微任务 Review 结论汇总（可选附录）
- [ ] Commit

**完成标准：** P0 主路径手测通过；README 含验收条目。

**预期改动点：**

| 路径 | 改动说明 |
|------|----------|
| `README.md` | 验收清单 / 快速开始（若脚手架已齐） |
| （无代码则写「无业务代码，仅文档」） | |

**建议 commit：** `docs: align README with P0 acceptance checklist`

---

## 与母计划映射

| 母任务 | 微任务 |
|--------|--------|
| Task 1 | T1.1–T1.3 |
| Task 2 | T2.1–T2.3 |
| Task 3 | T3.1–T3.3 |
| Task 4 | T4.1–T4.3 |
| Task 5 | T5.1–T5.2 |
| Task 6 | T6.1–T6.3 |
| Task 7 | T7.1–T7.2 |
| Task 8 | T8.1–T8.3（**T8.3 在 T9.3 后**） |
| Task 9 | T9.1–T9.3 |
| Task 10 | T10.1–T10.3 |
| Task 11 | T11.1–T11.3 |
| Task 12 | T12.1–T12.4 |

## 执行建议

1. **Subagent-Driven：** 每个微任务一个子代理 → 按 Review 模板复核改动点 → 再派下一个。
2. **Inline：** 按 Wave A→E 推进；每 Wave 结束做一次合并复核。
3. 实现代码仍以母计划中的完整片段为准；本文件管**粒度、顺序、验收与改动点**。

要开始执行时，从 **T1.1** 起，完成并 Review 后再进入 T1.2。
