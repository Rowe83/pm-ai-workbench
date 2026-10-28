# PM AI 工作台 P0 修订版实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 交付修订后的 P0 垂直切片：业务线条标签化、轻量需求池、引导式 RequirementSpec 完善、中保真原型 + REQ 标注、左右分栏 PRD HTML 定稿导出、多标签合规预检、按标签过滤的知识库检索。

**Architecture:** 仓库内 `api/`（FastAPI 模块化单体）+ `web/`（Next.js App Router）。模型调用仅经 `AiGatewayAdapter` → 自建 LiteLLM Proxy（CI 用 stub）。知识检索强制 `public ∪ selectedTags`。唯一交付物为 `prd_bundle` 双栏 HTML（`source` = RequirementSpec，`html_snapshot` = 定稿快照）。

**Tech Stack:** Next.js 15 + Tailwind CSS + shadcn/ui；Python 3.12 + FastAPI + SQLAlchemy 2 + Alembic + PostgreSQL；LiteLLM Proxy；Jinja2 + DaisyUI/Tailwind 受信模板；bleach 消毒；pytest + httpx。

**设计规格：** [`../specs/2026-10-23-pm-ai-workbench-p0-revision-design.md`](../specs/2026-10-23-pm-ai-workbench-p0-revision-design.md)

**微任务拆解（推荐按此执行）：** [`2026-10-27-pm-ai-workbench-p0-micro-tasks.md`](./2026-10-27-pm-ai-workbench-p0-micro-tasks.md) — 将 Task 1–12 拆为可独立 Review 的小任务，每项含完成标准与预期改动点清单。本文件保留完整实现细节与代码片段。

## Global Constraints

- 前端：仅 Next.js + Tailwind CSS + shadcn/ui；组件单文件 < 500 行。
- 后端：FastAPI 模块化单体；P0 不拆微服务。
- TypeScript 严格模式；禁止 `any`；前后端契约用 Interface / Pydantic。
- AI 出站：仅 `AiGatewayAdapter` → LiteLLM `/v1/chat/completions`；禁止业务直连厂商 SDK；Key 只在 LiteLLM。
- Prompt：统一放 `services/ai_engine/prompts/`（yaml/文本模板），禁止硬编码在 Python 业务逻辑。
- 检索：仅已发布文档且 `(public) OR (doc.tags ∩ requirement.tags ≠ ∅)`；禁止跨未选标签静默召回。
- LLM 不得直接产出可执行 HTML；仅 `render` 模板 + 消毒器生成。
- 原型引擎：DaisyUI/Tailwind 模板渲染；禁止 GrapesJS / OpenUI 作 P0 主引擎。
- 完备度门禁未通过禁止生成原型；存在未处理 `block` 禁止 `finalized`。
- 不单独导出分析报告；交付仅一份左右分栏 PRD HTML。
- 业务线条名单配置化；P0 种子为正式 8 标签：`intensive`（集约化）、`value_added`（增值产品）、`service_system`（服务体系（精准服务））、`marketing`（营销获客）、`financial_product`（金融产品）、`fund_advisory`（基金投顾业务）、`advisory_team`（投顾团队管理）、`credit_trading`（信用交易业务）。单测可用其中 ≥2 条（建议 `financial_product` + `fund_advisory`）。
- 项目根：`/Users/luoh/workspace/gitlab/pm-ai-workbench/`；若尚无 git，Task 1 中 `git init`。
- 提交：Conventional Commits（`feat:` / `fix:` / `test:` / `chore:`）；不入库密钥。
- 旧计划 `2026-10-21-pm-ai-workbench-p0*.md` 已过时，禁止按旧稿实现。

## 文件地图（待创建）

```text
pm-ai-workbench/
├── README.md
├── docker-compose.yml
├── litellm/config.yaml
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
└── web/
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
    │   │   ├── entry-panel.tsx
    │   │   ├── wizard-panel.tsx
    │   │   ├── chat-sidebar.tsx
    │   │   ├── confirm-card.tsx
    │   │   └── completeness-bar.tsx
    │   ├── dual-pane-preview.tsx
    │   ├── compliance-panel.tsx
    │   └── knowledge-browser.tsx
    └── src/lib/api.ts
```

---

### Task 1: 脚手架 — compose、API 配置、健康检查

**Files:**
- Create: `README.md`
- Create: `docker-compose.yml`
- Create: `litellm/config.yaml`
- Create: `api/pyproject.toml`
- Create: `api/app/config.py`
- Create: `api/app/db.py`
- Create: `api/app/main.py`
- Create: `api/app/__init__.py`
- Create: `api/tests/test_health.py`

**Interfaces:**
- Consumes: none
- Produces: `get_settings() -> Settings`, `get_db()`, FastAPI app with `GET /health`

- [ ] **Step 1: Write failing health test**

```python
# api/tests/test_health.py
from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)

def test_health():
    r = client.get("/health")
    assert r.status_code == 200
    assert r.json() == {"status": "ok"}
```

- [ ] **Step 2: Run test — expect FAIL**

Run: `cd api && pytest tests/test_health.py -v`  
Expected: FAIL (module missing)

- [ ] **Step 3: Implement scaffold**

```yaml
# docker-compose.yml
services:
  db:
    image: postgres:16-alpine
    environment:
      POSTGRES_USER: pm
      POSTGRES_PASSWORD: pm
      POSTGRES_DB: pm_ai
    ports:
      - "5432:5432"
    volumes:
      - pm_pg:/var/lib/postgresql/data
  litellm:
    image: ghcr.io/berriai/litellm:main-latest
    ports:
      - "4000:4000"
    volumes:
      - ./litellm/config.yaml:/app/config.yaml
    environment:
      LITELLM_MASTER_KEY: sk-litellm-local
      DEEPSEEK_API_KEY: ${DEEPSEEK_API_KEY:-}
    command: ["--config", "/app/config.yaml", "--port", "4000"]
volumes:
  pm_pg:
```

```yaml
# litellm/config.yaml
model_list:
  - model_name: deepseek-chat
    litellm_params:
      model: deepseek/deepseek-chat
      api_key: os.environ/DEEPSEEK_API_KEY
```

```toml
# api/pyproject.toml
[project]
name = "pm-ai-api"
version = "0.1.0"
requires-python = ">=3.12"
dependencies = [
  "fastapi>=0.115",
  "uvicorn[standard]>=0.32",
  "sqlalchemy>=2.0",
  "psycopg[binary]>=3.2",
  "pydantic-settings>=2.6",
  "alembic>=1.14",
  "jinja2>=3.1",
  "bleach>=6.2",
  "httpx>=0.28",
  "pyyaml>=6.0",
  "python-multipart>=0.0.12",
]

[project.optional-dependencies]
dev = ["pytest>=8.3", "pytest-asyncio>=0.24"]

[tool.setuptools.packages.find]
where = ["."]
include = ["app*"]
```

```python
# api/app/config.py
from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="PM_")
    database_url: str = "postgresql+psycopg://pm:pm@localhost:5432/pm_ai"
    ai_gateway_mode: str = "stub"  # stub | live
    ai_gateway_base_url: str = "http://localhost:4000"
    ai_gateway_api_key: str = "sk-litellm-local"
    ai_gateway_model: str = "deepseek-chat"
    prompts_dir: str = "../services/ai_engine/prompts"

def get_settings() -> Settings:
    return Settings()
```

```python
# api/app/db.py
from collections.abc import Generator
from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker
from app.config import get_settings

class Base(DeclarativeBase):
    pass

engine = create_engine(get_settings().database_url, pool_pre_ping=True)
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)

def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
```

```python
# api/app/main.py
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

app = FastAPI(title="PM AI Workbench API", version="0.2.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}
```

README 写明：启动 `docker compose up -d db`、`cd api && pip install -e ".[dev]"`、`uvicorn app.main:app --reload`；CI 使用 `PM_AI_GATEWAY_MODE=stub`。

- [ ] **Step 4: Run test — expect PASS**

Run: `cd api && pip install -e ".[dev]" && pytest tests/test_health.py -v`  
Expected: PASS

- [ ] **Step 5: Commit**

```bash
cd /Users/luoh/workspace/gitlab/pm-ai-workbench
git init   # 若尚无仓库
git add README.md docker-compose.yml litellm api
git commit -m "$(cat <<'EOF'
chore: scaffold FastAPI health endpoint and compose

EOF
)"
```

---

### Task 2: 业务线条标签字典 + 可访问标签 API

**Files:**
- Create: `api/app/models/biz_line.py`
- Create: `api/app/models/__init__.py`
- Create: `api/app/schemas/biz_line.py`
- Create: `api/app/deps.py`
- Create: `api/app/api/biz_lines.py`
- Create: `api/app/api/me.py`
- Create: `api/tests/conftest.py`
- Create: `api/tests/test_biz_lines.py`
- Modify: `api/app/main.py`

**Interfaces:**
- Consumes: `get_db`, `Base`
- Produces: `BizLine`, `UserBizLine`; `GET /biz-lines`; `GET /me/accessible-tags`（Header `X-User-Id`）；**无** `/me/context` 当前线条切换

- [ ] **Step 1: Write failing tests**

```python
# api/tests/test_biz_lines.py
def test_list_biz_lines(client, seed_lines):
    r = client.get("/biz-lines", headers={"X-User-Id": "u1"})
    assert r.status_code == 200
    codes = {x["code"] for x in r.json()}
    assert {
        "intensive",
        "value_added",
        "service_system",
        "marketing",
        "financial_product",
        "fund_advisory",
        "advisory_team",
        "credit_trading",
    }.issubset(codes)

def test_accessible_tags(client, seed_lines):
    r = client.get("/me/accessible-tags", headers={"X-User-Id": "u1"})
    assert r.status_code == 200
    codes = {x["code"] for x in r.json()}
    assert "financial_product" in codes
```

- [ ] **Step 2: Run — expect FAIL**

Run: `cd api && pytest tests/test_biz_lines.py -v`  
Expected: FAIL (routes missing)

- [ ] **Step 3: Implement models + routes**

```python
# api/app/models/biz_line.py
import uuid
from sqlalchemy import String, ForeignKey, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column
from app.db import Base

class BizLine(Base):
    __tablename__ = "biz_lines"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    code: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    name: Mapped[str] = mapped_column(String(128))
    status: Mapped[str] = mapped_column(String(16), default="active")

class UserBizLine(Base):
    __tablename__ = "user_biz_lines"
    __table_args__ = (UniqueConstraint("user_id", "biz_line_id"),)
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id: Mapped[str] = mapped_column(String(64), index=True)
    biz_line_id: Mapped[str] = mapped_column(ForeignKey("biz_lines.id"))
    role: Mapped[str] = mapped_column(String(16), default="editor")
```

```python
# api/app/deps.py
from fastapi import Depends, Header, HTTPException
from sqlalchemy.orm import Session
from app.db import get_db
from app.models.biz_line import UserBizLine, BizLine

def get_user_id(x_user_id: str = Header(alias="X-User-Id")) -> str:
    if not x_user_id:
        raise HTTPException(401, "X-User-Id required")
    return x_user_id

def get_accessible_tag_ids(
    db: Session = Depends(get_db),
    user_id: str = Depends(get_user_id),
) -> list[str]:
    rows = db.query(UserBizLine.biz_line_id).filter_by(user_id=user_id).all()
    return [r[0] for r in rows]

def assert_tags_accessible(tag_ids: list[str], accessible: list[str]) -> None:
    missing = set(tag_ids) - set(accessible)
    if missing:
        raise HTTPException(403, f"tags not accessible: {sorted(missing)}")
```

`conftest.py`：用 SQLite 内存或测试 Postgres；`seed_lines` fixture 创建正式 8 标签（见全局约束），并为 `u1` 授权全部（或至少 `financial_product` + `fund_advisory`）。`Base.metadata.create_all` 于 fixture 启动。

路由：`GET /biz-lines` 返回全部 active；`GET /me/accessible-tags` 返回用户授权标签。

- [ ] **Step 4: Run — expect PASS**

Run: `cd api && pytest tests/test_biz_lines.py -v`  
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add api
git commit -m "$(cat <<'EOF'
feat: add biz-line tag dictionary and accessible-tags API

EOF
)"
```

---

### Task 3: 需求池 — 多标签 CRUD + 状态机

**Files:**
- Create: `api/app/models/requirement.py`
- Create: `api/app/models/document.py`
- Create: `api/app/schemas/requirement.py`
- Create: `api/app/services/requirements.py`
- Create: `api/app/api/requirements.py`
- Create: `api/tests/test_requirements.py`
- Modify: `api/app/main.py`

**Interfaces:**
- Consumes: `assert_tags_accessible`, `get_accessible_tag_ids`
- Produces: `Requirement` with `biz_line_tag_ids: list[str]`；状态枚举见下；`CRUD /requirements`

状态：`draft | guiding | prototype_ready | prd_preview | compliance_pending | finalized`

```python
# association table requirement_biz_lines(requirement_id, biz_line_id)
```

- [ ] **Step 1: Write failing tests**

```python
def test_create_requirement_with_multi_tags(client, seed_lines):
    r = client.post(
        "/requirements",
        headers={"X-User-Id": "u1"},
        json={
            "title": "开户流程优化",
            "summary": "缩短开户步骤",
            "biz_line_tag_ids": [
                seed_lines["financial_product"],
                seed_lines["fund_advisory"],
            ],
        },
    )
    assert r.status_code == 201
    body = r.json()
    assert body["status"] == "draft"
    assert len(body["biz_line_tag_ids"]) == 2

def test_create_rejects_inaccessible_tag(client, seed_lines, seed_other_tag):
    r = client.post(
        "/requirements",
        headers={"X-User-Id": "u1"},
        json={"title": "x", "summary": "", "biz_line_tag_ids": [seed_other_tag]},
    )
    assert r.status_code == 403
```

- [ ] **Step 2: Run — expect FAIL**

- [ ] **Step 3: Implement models + service + routes**

`DocumentVersion`：`type="prd_bundle"`, `source` JSON nullable, `html_snapshot` Text nullable, `version` int, `status` in `draft|preview|confirmed`。

创建需求时同时建空 `DocumentVersion` v1。列表支持 `?tag_id=` 过滤（命中任一标签）。

- [ ] **Step 4: Run — expect PASS**

- [ ] **Step 5: Commit**

```bash
git commit -m "$(cat <<'EOF'
feat: add multi-tag requirement pool CRUD and status fields

EOF
)"
```

---

### Task 4: 知识库 + 严格标签检索

**Files:**
- Create: `api/app/models/knowledge.py`
- Create: `api/app/schemas/knowledge.py`
- Create: `api/app/knowledge/retrieve.py`
- Create: `api/app/api/knowledge.py`
- Create: `api/tests/test_retrieve.py`
- Modify: `api/app/main.py`

**Interfaces:**
- Consumes: requirement tag ids
- Produces: `retrieve(db, query, selected_tag_ids, requirement_id) -> list[Chunk]`；写 `RetrievalLog`；断言命中均在语料内

- [ ] **Step 1: Write failing tests**

```python
def test_retrieve_excludes_other_tag(client, seed_knowledge):
    # financial_product doc + fund_advisory doc published; query with only financial_product
    r = client.post(
        "/knowledge/retrieve",
        headers={"X-User-Id": "u1"},
        json={
            "requirement_id": seed_knowledge["req_id"],
            "query": "开户",
            "selected_tag_ids": [seed_knowledge["financial_product_id"]],
        },
    )
    assert r.status_code == 200
    hit_ids = {h["doc_id"] for h in r.json()["hits"]}
    assert seed_knowledge["financial_product_doc"] in hit_ids
    assert seed_knowledge["fund_advisory_doc"] not in hit_ids

def test_retrieve_includes_public(client, seed_knowledge):
    r = client.post(
        "/knowledge/retrieve",
        headers={"X-User-Id": "u1"},
        json={
            "requirement_id": seed_knowledge["req_id"],
            "query": "通用规范",
            "selected_tag_ids": [seed_knowledge["financial_product_id"]],
        },
    )
    hit_ids = {h["doc_id"] for h in r.json()["hits"]}
    assert seed_knowledge["public_doc"] in hit_ids

def test_retrieve_requires_tags(client, seed_knowledge):
    r = client.post(
        "/knowledge/retrieve",
        headers={"X-User-Id": "u1"},
        json={"requirement_id": seed_knowledge["req_id"], "query": "x", "selected_tag_ids": []},
    )
    assert r.status_code == 400
```

- [ ] **Step 2: Run — expect FAIL**

- [ ] **Step 3: Implement**

```python
# api/app/knowledge/retrieve.py
from sqlalchemy.orm import Session
from app.models.knowledge import KnowledgeDoc, KnowledgeSpace, RetrievalLog, knowledge_doc_tags


def retrieve(
    db: Session,
    *,
    requirement_id: str,
    query: str,
    selected_tag_ids: list[str],
    limit: int = 8,
) -> list[dict]:
    if not selected_tag_ids:
        raise ValueError("selected_tag_ids required")

    tagged_ids = {
        row[0]
        for row in db.query(knowledge_doc_tags.c.doc_id)
        .filter(knowledge_doc_tags.c.biz_line_id.in_(selected_tag_ids))
        .all()
    }
    public_ids = {
        row[0]
        for row in db.query(KnowledgeDoc.id)
        .join(KnowledgeSpace)
        .filter(KnowledgeSpace.scope == "public", KnowledgeDoc.status == "published")
        .all()
    }
    allowed_ids = tagged_ids | public_ids

    docs = (
        db.query(KnowledgeDoc)
        .filter(KnowledgeDoc.status == "published", KnowledgeDoc.id.in_(allowed_ids))
        .all()
    )
    q = query.strip().lower()
    hits: list[dict] = []
    for d in docs:
        blob = f"{d.title}\n{d.content or ''}".lower()
        if not q or q in blob:
            hits.append(
                {
                    "doc_id": d.id,
                    "title": d.title,
                    "snippet": (d.content or "")[:400],
                }
            )
        if len(hits) >= limit:
            break

    for h in hits:
        if h["doc_id"] not in allowed_ids:
            raise AssertionError(f"retrieval leak: {h['doc_id']}")

    log = RetrievalLog(
        requirement_id=requirement_id,
        query=query,
        selected_tag_ids=list(selected_tag_ids),
        hit_doc_ids=[h["doc_id"] for h in hits],
    )
    db.add(log)
    db.commit()
    return hits
```

`KnowledgeDoc` / `KnowledgeSpace` / `knowledge_doc_tags` / `RetrievalLog` 在同任务模型文件中定义：`KnowledgeSpace.scope` ∈ `public|bizLineTagged`；`RetrievalLog.selected_tag_ids` 与 `hit_doc_ids` 用 JSON 列存储。

知识文档：`biz_line_tag_ids` 多对多；`scope=public` 的 space 下文档可不强制业务标签。创建非 public 文档时若无标签 → 400。

- [ ] **Step 4: Run — expect PASS**

- [ ] **Step 5: Commit**

```bash
git commit -m "$(cat <<'EOF'
feat: add knowledge base with strict tag-filtered retrieval

EOF
)"
```

---

### Task 5: RequirementSpec Schema + 完备度门禁

**Files:**
- Create: `api/app/schemas/requirement_spec.py`
- Create: `api/app/services/completeness.py`
- Create: `api/tests/test_completeness.py`

**Interfaces:**
- Consumes: none
- Produces: `RequirementSpec` Pydantic model；`compute_completeness(spec) -> Completeness`；`ready_for_prototype: bool`

- [ ] **Step 1: Write failing tests**

```python
from app.schemas.requirement_spec import RequirementSpec, Section, Field, OpenQuestion
from app.services.completeness import compute_completeness

def test_not_ready_when_pending_question():
    spec = RequirementSpec(
        meta={"title": "t", "summary": "", "biz_line_tag_ids": ["a"], "inputs": []},
        sections=[
            Section(
                id="goals",
                title="背景与目标",
                status="confirmed",
                fields=[Field(id="goal", label="目标", value="缩短开户", status="confirmed")],
            )
        ],
        requirements=[{"id": "REQ-001", "section_id": "goals", "statement": "缩短开户"}],
        open_questions=[
            OpenQuestion(id="q1", prompt="用哪种方案?", options=["A", "B"], status="pending")
        ],
    )
    c = compute_completeness(spec)
    assert c.ready_for_prototype is False
    assert any("q1" in b or "pending" in b.lower() for b in c.blockers)

def test_ready_when_na_and_confirmed():
    spec = RequirementSpec(
        meta={"title": "t", "summary": "", "biz_line_tag_ids": ["a"], "inputs": []},
        sections=[
            Section(
                id="goals",
                title="背景与目标",
                status="confirmed",
                fields=[Field(id="goal", label="目标", value="x", status="confirmed")],
            ),
            Section(
                id="nfr",
                title="非功能",
                status="na",
                fields=[Field(id="perf", label="性能", value="", status="na", na_reason="本迭代不适用")],
            ),
        ],
        requirements=[{"id": "REQ-001", "section_id": "goals", "statement": "x"}],
        open_questions=[],
    )
    # mark all required sections present via DEFAULT_SECTION_IDS helper in module
    c = compute_completeness(spec)
    assert c.ready_for_prototype is True
```

- [ ] **Step 2: Run — expect FAIL**

- [ ] **Step 3: Implement schemas + completeness**

```python
# api/app/schemas/requirement_spec.py
from pydantic import BaseModel, Field as PydField
from typing import Literal

FieldStatus = Literal["empty", "draft", "confirmed", "na"]
QuestionStatus = Literal["pending", "resolved"]

class SpecField(BaseModel):
    id: str
    label: str
    value: str = ""
    status: FieldStatus = "empty"
    na_reason: str | None = None

class Section(BaseModel):
    id: str
    title: str
    status: FieldStatus = "empty"
    fields: list[SpecField] = PydField(default_factory=list)

class ReqItem(BaseModel):
    id: str  # REQ-xxx
    section_id: str
    statement: str
    priority: str | None = None

class OpenQuestion(BaseModel):
    id: str
    prompt: str
    options: list[str] | None = None
    selected_option_id: str | None = None
    status: QuestionStatus = "pending"

class SpecMeta(BaseModel):
    title: str
    summary: str = ""
    biz_line_tag_ids: list[str] = PydField(default_factory=list)
    inputs: list[dict] = PydField(default_factory=list)

class Completeness(BaseModel):
    ready_for_prototype: bool
    blockers: list[str] = PydField(default_factory=list)

class RequirementSpec(BaseModel):
    meta: SpecMeta
    sections: list[Section]
    requirements: list[ReqItem] = PydField(default_factory=list)
    open_questions: list[OpenQuestion] = PydField(default_factory=list)
    completeness: Completeness | None = None

DEFAULT_SECTIONS: list[tuple[str, str]] = [
    ("goals", "背景与目标"),
    ("users", "用户与场景"),
    ("scope", "范围"),
    ("flows", "主流程"),
    ("rules", "功能规则"),
    ("data", "数据与权限"),
    ("nfr", "非功能"),
    ("acceptance", "验收要点"),
]
```

```python
# api/app/services/completeness.py
from app.schemas.requirement_spec import RequirementSpec, Completeness, DEFAULT_SECTIONS

def compute_completeness(spec: RequirementSpec) -> Completeness:
    blockers: list[str] = []
    by_id = {s.id: s for s in spec.sections}
    for sid, title in DEFAULT_SECTIONS:
        sec = by_id.get(sid)
        if sec is None:
            blockers.append(f"missing section: {sid}")
            continue
        if sec.status == "na":
            continue
        if sec.status != "confirmed":
            blockers.append(f"section not confirmed: {sid}")
            continue
        for f in sec.fields:
            if f.status not in ("confirmed", "na"):
                blockers.append(f"field not ready: {sid}.{f.id}")
    for q in spec.open_questions:
        if q.status == "pending":
            blockers.append(f"open question pending: {q.id}")
    return Completeness(ready_for_prototype=len(blockers) == 0, blockers=blockers)
```

提供 `empty_spec(title, tag_ids) -> RequirementSpec` 生成带默认空章节的骨架。

- [ ] **Step 4: Run — expect PASS**

- [ ] **Step 5: Commit**

```bash
git commit -m "$(cat <<'EOF'
feat: add RequirementSpec schema and completeness gate

EOF
)"
```

---

### Task 6: AiGatewayAdapter + GuideAgent（stub）

**Files:**
- Create: `api/app/agents/gateway.py`
- Create: `api/app/agents/guide.py`
- Create: `services/ai_engine/prompts/guide_bootstrap.yaml`
- Create: `services/ai_engine/prompts/guide_turn.yaml`
- Create: `services/ai_engine/prompts/guide_suggest.yaml`
- Create: `api/tests/test_guide_agent.py`

**Interfaces:**
- Consumes: `RequirementSpec`, retrieval chunks
- Produces: `AiGatewayAdapter.chat_json(messages, schema) -> dict`；`GuideAgent.bootstrap|turn|suggest`

- [ ] **Step 1: Write failing tests**

```python
import pytest
from app.agents.guide import GuideAgent
from app.agents.gateway import AiGatewayAdapter
from app.services.completeness import empty_spec

@pytest.mark.asyncio
async def test_bootstrap_stub_returns_spec():
    agent = GuideAgent(AiGatewayAdapter(mode="stub"))
    spec = await agent.bootstrap(
        text="优化开户流程，减少三步到两步",
        tag_ids=["financial_product-id"],
        retrieval_chunks=[],
    )
    assert spec.meta.title
    assert any(s.id == "goals" for s in spec.sections)
    assert spec.completeness is not None
```

- [ ] **Step 2: Run — expect FAIL**

- [ ] **Step 3: Implement gateway + guide**

```python
# api/app/agents/gateway.py
import json
import httpx
from app.config import get_settings

class AiGatewayAdapter:
    def __init__(self, mode: str | None = None) -> None:
        s = get_settings()
        self.mode = mode or s.ai_gateway_mode
        self.base_url = s.ai_gateway_base_url.rstrip("/")
        self.api_key = s.ai_gateway_api_key
        self.model = s.ai_gateway_model

    async def chat_json(self, messages: list[dict], *, stub_payload: dict) -> dict:
        if self.mode == "stub":
            return stub_payload
        headers = {"Authorization": f"Bearer {self.api_key}"}
        body = {
            "model": self.model,
            "messages": messages,
            "response_format": {"type": "json_object"},
        }
        last_err: Exception | None = None
        for _ in range(2):
            try:
                async with httpx.AsyncClient(timeout=60.0) as client:
                    r = await client.post(
                        f"{self.base_url}/v1/chat/completions",
                        headers=headers,
                        json=body,
                    )
                    r.raise_for_status()
                    content = r.json()["choices"][0]["message"]["content"]
                    return json.loads(content)
            except Exception as e:  # noqa: BLE001 — retry then surface
                last_err = e
        raise RuntimeError(f"LiteLLM failed: {last_err}")
```

`GuideAgent.bootstrap`：加载 `guide_bootstrap.yaml` 模板 → stub 时返回带 1 个 REQ、goals 草稿、可能 1 个 pending question 的 Spec → `compute_completeness` 写回。`turn`/`suggest` 类似；JSON 校验失败时用上一版 Spec + 标记手填（测试覆盖一次 self-correction 路径可用 stub 序列）。

Prompt yaml 示例：

```yaml
# services/ai_engine/prompts/guide_bootstrap.yaml
system: |
  You are a PM requirements assistant. Output JSON matching RequirementSpec.
  Ask open_questions when ambiguous. Never invent cross-tag knowledge.
user_template: |
  tags: {{ tag_ids }}
  retrieval: {{ chunks }}
  input: {{ text }}
```

- [ ] **Step 4: Run — expect PASS**

- [ ] **Step 5: Commit**

```bash
git add api services
git commit -m "$(cat <<'EOF'
feat: add AiGatewayAdapter and GuideAgent with stub mode

EOF
)"
```

---

### Task 7: Guide / Spec HTTP API

**Files:**
- Create: `api/app/api/guide.py`
- Modify: `api/app/api/requirements.py`（GET/PATCH spec）
- Create: `api/tests/test_guide_api.py`
- Modify: `api/app/main.py`
- Modify: `api/app/services/requirements.py`（状态 → guiding）

**Interfaces:**
- `POST /requirements/{id}/guide/bootstrap` body `{text?, file?}`
- `POST /requirements/{id}/guide/turn` body `{message, focus_field?}`
- `POST /requirements/{id}/guide/suggest` body `{section_id}`
- `GET /requirements/{id}/spec`
- `PATCH /requirements/{id}/spec`（手改字段、确认问题、N/A）
- 无标签 → 400；bootstrap 前调用 retrieve

- [ ] **Step 1: Write failing API tests**（bootstrap 后 status=guiding；pending question 时 PATCH resolve 后 completeness 更新）

- [ ] **Step 2: Run — expect FAIL**

- [ ] **Step 3: Implement routes** — 持久化 `DocumentVersion.source`；每次写回后重算 completeness；`finalized` 拒绝 PATCH。

- [ ] **Step 4: Run — expect PASS**

- [ ] **Step 5: Commit**

```bash
git commit -m "$(cat <<'EOF'
feat: expose guided bootstrap/turn/suggest and spec patch APIs

EOF
)"
```

---

### Task 8: 多标签合规合并 + 定稿门禁

**Files:**
- Create: `api/app/models/compliance.py`
- Create: `api/app/schemas/compliance.py`
- Create: `api/app/compliance/merge.py`
- Create: `api/app/agents/compliance.py`
- Create: `api/app/api/compliance.py`
- Create: `api/app/services/finalize.py`
- Create: `services/ai_engine/prompts/compliance_check.yaml`
- Create: `api/tests/test_compliance_merge.py`
- Create: `api/tests/test_finalize.py`

**Interfaces:**
- `merge_results(runs) -> list[ResultItem]` 同 clauseId 取最高严重级（block > warn > info）
- `POST /requirements/{id}/compliance/run`
- `POST /requirements/{id}/finalize` — 有未处理 block → 409

- [ ] **Step 1: Write failing tests**

```python
from app.compliance.merge import merge_result_items

def test_merge_takes_highest_severity():
    items = [
        {"clause_id": "C1", "level": "warn", "message": "a", "source_tag_id": "t1"},
        {"clause_id": "C1", "level": "block", "message": "b", "source_tag_id": "t2"},
        {"clause_id": "C2", "level": "info", "message": "c", "source_tag_id": "t1"},
    ]
    merged = merge_result_items(items)
    by = {i["clause_id"]: i for i in merged}
    assert by["C1"]["level"] == "block"
    assert by["C1"]["source_tag_id"] == "t2"
    assert "C2" in by

def test_finalize_blocked(client, req_with_block):
    r = client.post(f"/requirements/{req_with_block}/finalize", headers={"X-User-Id": "u1"})
    assert r.status_code == 409
```

- [ ] **Step 2–4: Implement merge、ComplianceAgent(stub)、run API、finalize**（finalize 仅在已有 html_snapshot 且无 block 时将 requirement → finalized，document → confirmed）

- [ ] **Step 5: Commit**

```bash
git commit -m "$(cat <<'EOF'
feat: merge multi-tag compliance runs and gate finalize

EOF
)"
```

---

### Task 9: PrototypeModel + 双栏 HTML 渲染与消毒

**Files:**
- Create: `api/app/schemas/prototype.py`
- Create: `api/app/render/prototype_model.py`
- Create: `api/app/render/sanitize.py`
- Create: `api/app/render/html.py`
- Create: `api/app/render/templates/dual_pane.html.j2`
- Create: `api/app/render/templates/prototype_page.html.j2`
- Create: `api/app/api/prototype.py`
- Create: `api/tests/test_render_dual_pane.py`
- Modify: `api/app/main.py`

**Interfaces:**
- `build_prototype_model(spec) -> PrototypeModel`
- `render_dual_pane(spec, model) -> str`
- `sanitize_html(html) -> str`
- `POST /requirements/{id}/prototype/generate` — 若 `not ready_for_prototype` → 400
- `GET /requirements/{id}/prd/preview`
- `GET /requirements/{id}/export.html`

- [ ] **Step 1: Write failing tests**

```python
from app.schemas.requirement_spec import RequirementSpec
from app.render.prototype_model import build_prototype_model
from app.render.html import render_dual_pane
from app.render.sanitize import sanitize_html

def test_dual_pane_contains_bidirectional_req_anchors(ready_spec: RequirementSpec):
    model = build_prototype_model(ready_spec)
    html = render_dual_pane(ready_spec, model)
    assert 'data-req-id="REQ-001"' in html
    assert 'id="REQ-001"' in html
    assert "prototype-pane" in html and "requirements-pane" in html
    clean = sanitize_html(html)
    assert "onclick=" not in clean.lower()
    assert "<script src=" not in clean.lower()

def test_generate_rejects_incomplete(client, incomplete_req_id):
    r = client.post(
        f"/requirements/{incomplete_req_id}/prototype/generate",
        headers={"X-User-Id": "u1"},
    )
    assert r.status_code == 400
```

- [ ] **Step 2: Run — expect FAIL**

- [ ] **Step 3: Implement**

`PrototypeModel`：

```python
class Widget(BaseModel):
    id: str
    kind: Literal["button", "input", "list", "modal", "text"]
    label: str
    req_ids: list[str]

class Page(BaseModel):
    id: str
    title: str
    widgets: list[Widget]

class PrototypeModel(BaseModel):
    pages: list[Page]
    unmapped_req_ids: list[str] = []
```

`build_prototype_model`：按 `flows`/`rules` 章节确定性映射页面；每条 REQ 尽量挂到一控件；挂不上进 `unmapped_req_ids`（警告不阻断）。

Jinja 双栏模板：左侧渲染 pages + 徽章；右侧渲染 requirements 列表；内联最小 JS（仅允许模板内打包的静态脚本字符串，经 sanitize 白名单保留）。

`sanitize_html`：bleach 去掉事件属性与外部 script；允许 `class`/`id`/`data-req-id`/`data-page`。

成功生成后：写 `html_snapshot`，状态 → `prd_preview`。

- [ ] **Step 4: Run — expect PASS**

- [ ] **Step 5: Commit**

```bash
git commit -m "$(cat <<'EOF'
feat: render mid-fi dual-pane PRD HTML with REQ anchors

EOF
)"
```

---

### Task 10: Next.js 工作台脚手架 + API client + 标签筛选

**Files:**
- Create: `web/package.json`, `web/tsconfig.json`, `web/next.config.ts`, `web/tailwind.config.ts`, `web/src/app/layout.tsx`, `web/src/app/page.tsx`
- Create: `web/src/lib/api.ts`
- Create: `web/src/lib/types.ts`
- Create: `web/src/components/tag-filter.tsx`
- Create: `web/src/app/requirements/page.tsx`
- Create: `web/src/components/requirement-table.tsx`

**Interfaces:**
- `api.getAccessibleTags()`, `api.listRequirements(tagId?)`, `api.createRequirement(...)`
- 类型与后端 JSON 字段一致（snake_case 或统一 camelCase transformer，二选一并在 `types.ts` 固定）

- [ ] **Step 1: Scaffold Next.js 15 + Tailwind + 基础 shadcn button/input**（可用 `npx create-next-app` 后精简）

- [ ] **Step 2: Implement `types.ts` + `api.ts`**

```typescript
// web/src/lib/types.ts
export type BizLineTag = { id: string; code: string; name: string; status: string }
export type Requirement = {
  id: string
  title: string
  summary: string
  status: string
  biz_line_tag_ids: string[]
}
```

```typescript
// web/src/lib/api.ts
const BASE = process.env.NEXT_PUBLIC_API_BASE ?? "http://localhost:8000"
const headers = () => ({
  "Content-Type": "application/json",
  "X-User-Id": process.env.NEXT_PUBLIC_DEV_USER_ID ?? "u1",
})

export const api = {
  async getAccessibleTags() {
    const r = await fetch(`${BASE}/me/accessible-tags`, { headers: headers() })
    if (!r.ok) throw new Error(await r.text())
    return r.json()
  },
  async listRequirements(tagId?: string) {
    const q = tagId ? `?tag_id=${encodeURIComponent(tagId)}` : ""
    const r = await fetch(`${BASE}/requirements${q}`, { headers: headers() })
    if (!r.ok) throw new Error(await r.text())
    return r.json()
  },
  // ... createRequirement, getSpec, bootstrap, etc. 在后续任务补全
}
```

- [ ] **Step 3: TagFilter + 需求列表页**（多选标签创建需求；表格展示状态）

- [ ] **Step 4: 手动验证** — `npm run dev` + API；创建带双标签需求

- [ ] **Step 5: Commit**

```bash
git add web
git commit -m "$(cat <<'EOF'
feat: scaffold Next.js workbench with tag filter and requirement list

EOF
)"
```

---

### Task 11: 引导工作区 UI（入口 / 向导 / 对话 / 完备度）

**Files:**
- Create: `web/src/app/requirements/[id]/page.tsx`
- Create: `web/src/components/guided-workspace/entry-panel.tsx`
- Create: `web/src/components/guided-workspace/wizard-panel.tsx`
- Create: `web/src/components/guided-workspace/chat-sidebar.tsx`
- Create: `web/src/components/guided-workspace/confirm-card.tsx`
- Create: `web/src/components/guided-workspace/completeness-bar.tsx`
- Modify: `web/src/lib/api.ts`

**Interfaces:**
- 页面加载 `GET spec`；入口调用 bootstrap；向导 PATCH 字段 / suggest；侧栏 turn；ConfirmCard resolve openQuestions
- 「生成原型」按钮：`disabled={!completeness.ready_for_prototype}`，并展示 blockers

- [ ] **Step 1: 实现 entry-panel**（textarea + 文件上传 input；无标签时禁用并提示）

- [ ] **Step 2: 实现 wizard + completeness-bar + confirm-card**

- [ ] **Step 3: 实现 chat-sidebar**

- [ ] **Step 4: 组合到 `[id]/page.tsx`**（单文件勿超 500 行，逻辑下沉子组件）

- [ ] **Step 5: 手测 stub 路径** — bootstrap → 确认问题 → 门禁亮起

- [ ] **Step 6: Commit**

```bash
git commit -m "$(cat <<'EOF'
feat: add guided workspace with wizard, chat, and completeness gate UI

EOF
)"
```

---

### Task 12: 双栏预览、合规面板、定稿导出 + 知识库页

**Files:**
- Create: `web/src/components/dual-pane-preview.tsx`
- Create: `web/src/components/compliance-panel.tsx`
- Create: `web/src/components/knowledge-browser.tsx`
- Create: `web/src/app/knowledge/page.tsx`
- Modify: `web/src/app/requirements/[id]/page.tsx`
- Modify: `web/src/lib/api.ts`

- [ ] **Step 1: dual-pane-preview** — iframe `srcDoc` 加载 preview HTML；提供「重新生成」「导出」

- [ ] **Step 2: compliance-panel** — 跑预检、展示 block/warn、阻断时禁用定稿

- [ ] **Step 3: knowledge-browser** — 上传/发布/打标；列表按标签筛

- [ ] **Step 4: 端到端手测主路径**（双标签需求 → 引导 → 原型 → 合规 → 定稿 → 下载 HTML 含 REQ 互跳）

- [ ] **Step 5: 更新 README** 验收清单对齐设计 §14.2

- [ ] **Step 6: Commit**

```bash
git commit -m "$(cat <<'EOF'
feat: add dual-pane preview, compliance panel, and knowledge UI

EOF
)"
```

---

## Spec 覆盖自检

| 规格要点 | 任务 |
|----------|------|
| 标签模型 / 无强制当前线条 | T2, T3, T10 |
| 严格标签检索 + public | T4 |
| RequirementSpec + 完备度 + N/A | T5, T7, T11 |
| GuideAgent bootstrap/turn/suggest | T6, T7, T11 |
| 中保真模板原型 + REQ 双向 | T9, T12 |
| 仅一份双栏 PRD HTML | T9, T12 |
| 多标签合规合并 + finalize 门禁 | T8, T12 |
| LiteLLM / stub / prompts 目录 | T1, T6 |
| 知识库打标 | T4, T12 |

**占位符扫描：** 已去除检索实现中的省略号；T3/T7/T8/T11 的「Implement」步骤含关键断言与状态迁移，模型字段以本计划 Interfaces 与设计规格 §10 为准。

**类型一致性：** 全程使用 `biz_line_tag_ids`、`RequirementSpec`、`ready_for_prototype`、`prd_bundle`、`REQ-xxx`。

---

## 执行交接

Plan complete and saved to `docs/superpowers/plans/2026-10-23-pm-ai-workbench-p0-revision.md`.

**推荐执行粒度：** 使用 [`2026-10-27-pm-ai-workbench-p0-micro-tasks.md`](./2026-10-27-pm-ai-workbench-p0-micro-tasks.md) 中的微任务（T1.1 … T12.4）；每完成一项填写 Review（验证结果 + 改动点），通过后再开下一项。

**两种执行方式：**

1. **Subagent-Driven（推荐）** — 每个**微任务**派一个新子代理，任务间按改动点清单复核  
2. **Inline Execution** — 本会话按 `executing-plans` 批量执行并设检查点  

要选哪一种？
