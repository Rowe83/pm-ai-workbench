# PM AI 工作台 P0 实现计划（中文）

> **已过时（2026-10-23）：** 请勿按本文实现。请改用 [`2026-10-23-pm-ai-workbench-p0-revision.md`](./2026-10-23-pm-ai-workbench-p0-revision.md)（标签模型、引导式 GuideAgent、左右分栏 PRD HTML）。
>
> **英文原版：** [`2026-10-21-pm-ai-workbench-p0.md`](./2026-10-21-pm-ai-workbench-p0.md)（与本文件内容同步；代码示例以英文版为准时可对照）
>
> **面向智能体执行者：** 必须配合子技能 `superpowers:subagent-driven-development`（推荐）或 `superpowers:executing-plans`，按任务逐步实现。步骤使用复选框（`- [ ]`）跟踪进度。

**目标：** 交付 P0 垂直切片：按业务线条隔离的需求池、分析/PRD 生成与可交互 HTML 导出、合规预检、知识库（先元数据/关键词检索）。

**架构：** 新建仓库，FastAPI 模块化单体（`api/`）+ Next.js App Router 工作台（`web/`）。全部模型调用经 `AiGatewayAdapter` → **自建 LiteLLM Proxy**（OpenAI 兼容；Deepseek 等在 LiteLLM 配置中路由；CI 使用 stub）。知识检索强制 `public ∪ currentBizLine`。文档存储结构化 `source` 与渲染后的 `html_snapshot`。

**技术栈：** Next.js 15 + Tailwind CSS + shadcn/ui；Python 3.12 + FastAPI + SQLAlchemy 2 + Alembic + PostgreSQL；**LiteLLM Proxy** 作大模型网关；Jinja2 渲染 HTML；pytest + httpx；Playwright 可选做冒烟。

**设计规格：** `docs/superpowers/specs/2026-10-21-pm-ai-workbench-p0-design.md`（保持同步，或复制到新仓库 `docs/`）。

## 全局约束

- 前端：仅 Next.js + Tailwind CSS + shadcn/ui（不用 Vue/SoybeanAdmin）。
- 后端：FastAPI 模块化单体；P0 不拆微服务。
- AI 出站：仅经 `AiGatewayAdapter` → LiteLLM Proxy（`/v1/chat/completions`）。不锁定厂商/型号；厂商 Key 只放在 LiteLLM 配置。业务代码禁止直连模型 SDK。
- 检索语料：仅已发布文档 `public ∪ bizLine`；禁止静默跨线条命中。
- LLM 不得直接产出可执行 HTML；仅由 `render` 模块模板 + 消毒器生成。
- 智能体产出均为草稿；`finalized` 需 PM 确认且无未处理的 `block` 合规项。
- 业务线条名单配置化（占位 `finance`、`smart_product` 即可）。
- 代码项目根目录：`/Users/luoh/workspace/gitlab/pm-ai-workbench/`（新建 git 仓库；勿在 `msh5news` Vue 应用内实现）。
- 提交：Conventional Commits（`feat:`、`fix:`、`test:`、`chore:`）；仓库不入库密钥。

## 文件地图（待创建）

```text
pm-ai-workbench/
├── README.md
├── docker-compose.yml          # postgres + litellm
├── litellm/
│   └── config.yaml             # 模型列表（deepseek 等）
├── api/
│   ├── pyproject.toml
│   ├── alembic.ini
│   ├── alembic/versions/
│   ├── app/
│   │   ├── main.py
│   │   ├── config.py
│   │   ├── db.py
│   │   ├── deps.py             # 当前用户 + 业务线条
│   │   ├── models/
│   │   │   ├── __init__.py
│   │   │   ├── biz_line.py
│   │   │   ├── requirement.py
│   │   │   ├── document.py
│   │   │   ├── knowledge.py
│   │   │   ├── compliance.py
│   │   │   └── audit.py
│   │   ├── schemas/
│   │   ├── api/
│   │   │   ├── biz_lines.py
│   │   │   ├── me.py
│   │   │   ├── requirements.py
│   │   │   ├── documents.py
│   │   │   ├── compliance.py
│   │   │   └── knowledge.py
│   │   ├── knowledge/retrieve.py
│   │   ├── agents/
│   │   │   ├── gateway.py
│   │   │   ├── doc_gen.py
│   │   │   └── compliance.py
│   │   ├── compliance/service.py
│   │   ├── render/html.py
│   │   ├── render/templates/document.html.j2
│   │   └── services/
│   │       ├── requirements.py
│   │       └── finalize.py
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
    │   ├── biz-line-switcher.tsx
    │   ├── requirement-table.tsx
    │   ├── doc-workspace.tsx
    │   ├── html-preview.tsx
    │   ├── compliance-panel.tsx
    │   └── knowledge-browser.tsx
    └── src/lib/api.ts
```

---

### 任务 1：搭建 API 仓库、配置、DB Session、健康检查

**文件：**
- 创建：`pm-ai-workbench/README.md`
- 创建：`pm-ai-workbench/docker-compose.yml`
- 创建：`pm-ai-workbench/api/pyproject.toml`
- 创建：`pm-ai-workbench/api/app/config.py`
- 创建：`pm-ai-workbench/api/app/db.py`
- 创建：`pm-ai-workbench/api/app/main.py`
- 创建：`pm-ai-workbench/api/tests/test_health.py`

**接口边界：**
- 依赖：无
- 产出：`get_settings()`、`get_db()`、带 `GET /health` 的 FastAPI 应用

- [ ] **步骤 1：创建仓库根目录与 docker-compose**

```yaml
# pm-ai-workbench/docker-compose.yml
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

同时创建 `litellm/config.yaml`，至少配置一个模型别名（如 `deepseek-chat` → Deepseek）。CI 保持 `PM_AI_GATEWAY_MODE=stub`，可不启动 LiteLLM。

- [ ] **步骤 2：编写会失败的健康检查测试**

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

- [ ] **步骤 3：跑测试确认失败**

执行：`cd api && pytest tests/test_health.py -v`  
预期：FAIL（模块/应用尚不存在）

- [ ] **步骤 4：实现最小应用**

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
]

[project.optional-dependencies]
dev = ["pytest>=8.3", "pytest-asyncio>=0.24"]
```

```python
# api/app/config.py
from pydantic_settings import BaseSettings

class Settings(BaseSettings):
    database_url: str = "postgresql+psycopg://pm:pm@localhost:5432/pm_ai"
    ai_gateway_mode: str = "stub"  # stub | live
    ai_gateway_base_url: str = "http://localhost:4000"  # LiteLLM
    ai_gateway_api_key: str = "sk-litellm-local"
    ai_gateway_model: str = "deepseek-chat"  # LiteLLM 模型别名；不锁定厂商
    class Config:
        env_prefix = "PM_"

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

app = FastAPI(title="PM AI Workbench API", version="0.1.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/health")
def health():
    return {"status": "ok"}
```

- [ ] **步骤 5：跑测试确认通过**

执行：`cd api && pip install -e ".[dev]" && pytest tests/test_health.py -v`  
预期：PASS

- [ ] **步骤 6：提交**

```bash
cd /Users/luoh/workspace/gitlab/pm-ai-workbench
git init
git add README.md docker-compose.yml api
git commit -m "chore: scaffold FastAPI health endpoint and postgres compose"
```

---

### 任务 2：业务线条模型、种子数据、列表 API、当前上下文

**文件：**
- 创建：`api/app/models/biz_line.py`
- 创建：`api/app/models/__init__.py`
- 创建：`api/app/schemas/biz_line.py`
- 创建：`api/app/deps.py`
- 创建：`api/app/api/biz_lines.py`
- 创建：`api/app/api/me.py`
- 创建：`api/tests/conftest.py`
- 创建：`api/tests/test_biz_lines.py`
- 修改：`api/app/main.py`

**接口边界：**
- 依赖：`get_db`、`Base`
- 产出：`BizLine`、`UserBizLine`；`GET /biz-lines`；`GET/PATCH /me/context`（请求头 `X-User-Id`，P0 Mock 鉴权）

- [ ] **步骤 1：编写会失败的测试**

```python
# api/tests/test_biz_lines.py
def test_list_biz_lines(client, seed_lines):
    r = client.get("/biz-lines", headers={"X-User-Id": "u1"})
    assert r.status_code == 200
    codes = {x["code"] for x in r.json()}
    assert {"finance", "smart_product"}.issubset(codes)

def test_set_current_biz_line(client, seed_lines):
    r = client.patch(
        "/me/context",
        headers={"X-User-Id": "u1"},
        json={"biz_line_id": seed_lines["finance"]},
    )
    assert r.status_code == 200
    assert r.json()["current_biz_line"]["code"] == "finance"
```

- [ ] **步骤 2：跑测试 — 预期 FAIL**

执行：`pytest api/tests/test_biz_lines.py -v`  
预期：FAIL（路由尚未存在）

- [ ] **步骤 3：实现模型 + deps + 路由**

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

class UserContext(Base):
    __tablename__ = "user_contexts"
    user_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    current_biz_line_id: Mapped[str | None] = mapped_column(ForeignKey("biz_lines.id"), nullable=True)
```

```python
# api/app/deps.py
from fastapi import Depends, Header, HTTPException
from sqlalchemy.orm import Session
from app.db import get_db
from app.models.biz_line import UserBizLine, UserContext, BizLine

def get_user_id(x_user_id: str = Header(alias="X-User-Id")) -> str:
    if not x_user_id:
        raise HTTPException(401, "X-User-Id required")
    return x_user_id

def get_current_biz_line(
    db: Session = Depends(get_db),
    user_id: str = Depends(get_user_id),
) -> BizLine:
    ctx = db.get(UserContext, user_id)
    if not ctx or not ctx.current_biz_line_id:
        raise HTTPException(400, "current biz line not set")
    link = (
        db.query(UserBizLine)
        .filter_by(user_id=user_id, biz_line_id=ctx.current_biz_line_id)
        .first()
    )
    if not link:
        raise HTTPException(403, "no access to current biz line")
    line = db.get(BizLine, ctx.current_biz_line_id)
    if not line or line.status != "active":
        raise HTTPException(400, "biz line unavailable")
    return line
```

接线：`GET /biz-lines`（仅返回用户可访问线条）、`GET /me/context`、`PATCH /me/context`（校验 `UserBizLine`）。在 `conftest.py` 建表，种子 `finance` / `smart_product`，给 `u1` 授予两条线权限。

- [ ] **步骤 4：跑测试 — 预期 PASS**

执行：`pytest api/tests/test_biz_lines.py -v`

- [ ] **步骤 5：提交**

```bash
git add api
git commit -m "feat: add biz line model, seed, and user context API"
```

---

### 任务 3：需求 CRUD + 状态机

**文件：**
- 创建：`api/app/models/requirement.py`
- 创建：`api/app/schemas/requirement.py`
- 创建：`api/app/services/requirements.py`
- 创建：`api/app/api/requirements.py`
- 创建：`api/tests/test_requirements.py`

**接口边界：**
- 依赖：`get_current_biz_line`、`get_user_id`
- 产出：`Requirement`，状态 `draft|analyzing|prd_drafting|compliance_pending|finalized`；经 `POST /requirements/{id}/transition` 迁移

允许迁移表：

```python
ALLOWED = {
    "draft": {"analyzing"},
    "analyzing": {"prd_drafting", "draft"},
    "prd_drafting": {"compliance_pending", "analyzing"},
    "compliance_pending": {"prd_drafting", "finalized"},
    "finalized": set(),  # 修订在任务 8 通过新版本处理
}
```

- [ ] **步骤 1：编写会失败的测试**

```python
def test_create_requirement_binds_current_line(client, seed_lines):
    client.patch("/me/context", headers={"X-User-Id": "u1"}, json={"biz_line_id": seed_lines["finance"]})
    r = client.post(
        "/requirements",
        headers={"X-User-Id": "u1"},
        json={"title": "支付限额优化", "summary": "提升限额配置效率"},
    )
    assert r.status_code == 201
    body = r.json()
    assert body["status"] == "draft"
    assert body["biz_line_id"] == seed_lines["finance"]

def test_illegal_transition_rejected(client, seeded_requirement):
    r = client.post(
        f"/requirements/{seeded_requirement}/transition",
        headers={"X-User-Id": "u1"},
        json={"to_status": "finalized"},
    )
    assert r.status_code == 400
```

- [ ] **步骤 2：跑测试 — 预期 FAIL**

- [ ] **步骤 3：实现模型 + 服务 + 路由**

```python
# api/app/services/requirements.py（核心）
def transition(req, to_status: str) -> None:
    allowed = ALLOWED.get(req.status, set())
    if to_status not in allowed:
        raise ValueError(f"cannot transition {req.status} -> {to_status}")
    req.status = to_status
```

将 `ValueError` 映射为 HTTP 400。列表接口仅按当前业务线条过滤。

- [ ] **步骤 4：跑测试 — 预期 PASS**

- [ ] **步骤 5：提交**

```bash
git commit -am "feat: add requirement pool CRUD and status transitions"
```

---

### 任务 4：知识空间、文档、L2 检索 + 隔离审计

**文件：**
- 创建：`api/app/models/knowledge.py`
- 创建：`api/app/knowledge/retrieve.py`
- 创建：`api/app/api/knowledge.py`
- 创建：`api/tests/test_knowledge_retrieve.py`

**接口边界：**
- 依赖：`BizLine`、已发布 `KnowledgeDoc`
- 产出：`retrieve(db, biz_line_id, query, limit) -> list[Chunk]`；`POST /knowledge/retrieve`；`RetrievalLog` 记录

- [ ] **步骤 1：编写会失败的跨线条隔离测试**

```python
def test_retrieve_never_returns_other_line_private_docs(client, seed_knowledge):
    """finance 上下文不得看到 smart_product 私有已发布文档。"""
    client.patch("/me/context", headers={"X-User-Id": "u1"}, json={"biz_line_id": seed_knowledge["finance_line_id"]})
    r = client.post(
        "/knowledge/retrieve",
        headers={"X-User-Id": "u1"},
        json={"query": "限额", "requirement_id": None},
    )
    assert r.status_code == 200
    titles = {h["title"] for h in r.json()["hits"]}
    assert "金融限额制度" in titles
    assert "智能产品私有语料" not in titles
    assert "公共写作规范" in titles  # 公共空间
```

- [ ] **步骤 2：跑测试 — 预期 FAIL**

- [ ] **步骤 3：实现 retrieve**

```python
# api/app/knowledge/retrieve.py
from sqlalchemy import or_, and_
from sqlalchemy.orm import Session
from app.models.knowledge import KnowledgeDoc, KnowledgeSpace, RetrievalLog

def retrieve(db: Session, *, biz_line_id: str, query: str, requirement_id: str | None, limit: int = 8):
    q = f"%{query.strip()}%"
    spaces = (
        db.query(KnowledgeSpace)
        .filter(
            or_(
                KnowledgeSpace.scope == "public",
                and_(KnowledgeSpace.scope == "biz_line", KnowledgeSpace.biz_line_id == biz_line_id),
            )
        )
        .all()
    )
    space_ids = [s.id for s in spaces]
    docs = (
        db.query(KnowledgeDoc)
        .filter(
            KnowledgeDoc.space_id.in_(space_ids),
            KnowledgeDoc.status == "published",
            or_(KnowledgeDoc.title.ilike(q), KnowledgeDoc.content.ilike(q)),
        )
        .limit(limit)
        .all()
    )
    # 硬断言：命中不得超出允许空间
    allowed = set(space_ids)
    assert all(d.space_id in allowed for d in docs)
    log = RetrievalLog(
        requirement_id=requirement_id,
        query=query,
        hit_doc_ids=[d.id for d in docs],
        biz_line_id=biz_line_id,
    )
    db.add(log)
    db.commit()
    return docs
```

同时实现空间/文档 CRUD：`pending|published`，以及线条权限（editor 可上传；发布需 editor+）。

- [ ] **步骤 4：跑测试 — 预期 PASS**

- [ ] **步骤 5：提交**

```bash
git commit -am "feat: add knowledge spaces and biz-line-scoped retrieve"
```

---

### 任务 5：AiGatewayAdapter + DocGenAgent

**文件：**
- 创建：`api/app/agents/gateway.py`
- 创建：`api/app/agents/doc_gen.py`
- 创建：`api/app/models/document.py`
- 创建：`api/app/api/documents.py`
- 创建：`api/tests/test_doc_gen.py`

**接口边界：**
- 依赖：`retrieve()`、`Requirement`
- 产出：`DocumentVersion(source: dict, type: analysis|prd, status: draft)`；`POST /requirements/{id}/documents/generate`

- [ ] **步骤 1：编写会失败的测试（stub 网关）**

```python
def test_generate_analysis_creates_structured_source(client, seeded_requirement, seed_knowledge, monkeypatch):
    monkeypatch.setenv("PM_AI_GATEWAY_MODE", "stub")
    r = client.post(
        f"/requirements/{seeded_requirement}/documents/generate",
        headers={"X-User-Id": "u1"},
        json={"type": "analysis", "user_hint": "关注合规与体验"},
    )
    assert r.status_code == 200
    source = r.json()["source"]
    assert "sections" in source
    assert isinstance(source["sections"], list)
    assert len(source["sections"]) >= 1
```

- [ ] **步骤 2：跑测试 — 预期 FAIL**

- [ ] **步骤 3：实现 stub + live 网关与文档生成**

```python
# api/app/agents/gateway.py
class AiGatewayAdapter:
    def __init__(self, settings):
        self.mode = settings.ai_gateway_mode

    def chat_json(self, *, system: str, user: str) -> dict:
        if self.mode == "stub":
            return {
                "sections": [
                    {"id": "bg", "title": "背景", "body": user[:500]},
                    {"id": "goals", "title": "目标", "body": "待补充"},
                ]
            }
        # live: POST {base_url}/v1/chat/completions（LiteLLM OpenAI 兼容）
        # body: model=settings.ai_gateway_model, messages=[system,user], 支持则加 response_format json
        # 仅解析 assistant 内容为 JSON 对象
```

```python
# api/app/agents/doc_gen.py
def generate_document(db, *, requirement, doc_type: str, user_hint: str, biz_line_id: str) -> dict:
    chunks = retrieve(db, biz_line_id=biz_line_id, query=requirement.title, requirement_id=requirement.id)
    context = "\n\n".join(f"[{c.title}]\n{c.content[:1000]}" for c in chunks)
    system = "You are a PM assistant. Return JSON with key sections: [{id,title,body}]."
    user = f"type={doc_type}\ntitle={requirement.title}\nsummary={requirement.summary}\nhint={user_hint}\nknowledge:\n{context}"
    source = AiGatewayAdapter(get_settings()).chat_json(system=system, user=user)
    # 持久化 DocumentVersion status=draft
    return source
```

成功后：若 `doc_type==analysis` 且需求为 `draft`，迁移到 `analyzing`；若为 `prd`，允许从 `analyzing`/`prd_drafting` → `prd_drafting`。

- [ ] **步骤 4：跑测试 — 预期 PASS**

- [ ] **步骤 5：提交**

```bash
git commit -am "feat: add DocGenAgent with stub AI gateway"
```

---

### 任务 6：HTML 渲染、消毒、预览 + 导出

**文件：**
- 创建：`api/app/render/html.py`
- 创建：`api/app/render/templates/document.html.j2`
- 创建：`api/tests/test_render_html.py`
- 修改：`api/app/api/documents.py`

**接口边界：**
- 依赖：`DocumentVersion.source`
- 产出：`render_document_html(source, meta) -> str`；`GET .../preview-html`；`GET .../export-html`

- [ ] **步骤 1：编写会失败的消毒器测试**

```python
from app.render.html import render_document_html, sanitize_html

def test_sanitize_strips_script_and_handlers():
    dirty = '<h1 onclick="alert(1)">X</h1><script>alert(2)</script><p>ok</p>'
    clean = sanitize_html(dirty)
    assert "script" not in clean.lower()
    assert "onclick" not in clean.lower()
    assert "ok" in clean

def test_render_includes_toc_and_sections():
    html = render_document_html(
        {"sections": [{"id": "a", "title": "背景", "body": "内容A"}]},
        meta={"title": "测试需求"},
    )
    assert 'id="toc"' in html
    assert 'data-section="a"' in html
    assert "内容A" in html
```

- [ ] **步骤 2：跑测试 — 预期 FAIL**

- [ ] **步骤 3：实现 Jinja 模板 + bleach**

模板要求：`#toc` 锚点链接、每章可折叠 `<details>`、仅内联最小 JS（展开全部，无外部 URL）、打印样式。

```python
# api/app/render/html.py
import bleach
from jinja2 import Environment, FileSystemLoader, select_autoescape
from pathlib import Path

ALLOWED_TAGS = bleach.sanitizer.ALLOWED_TAGS | {"article", "section", "nav", "details", "summary", "h1", "h2", "h3"}
ALLOWED_ATTRS = {"*": ["id", "class", "data-section"], "a": ["href"]}

def sanitize_html(html: str) -> str:
    return bleach.clean(html, tags=ALLOWED_TAGS, attributes=ALLOWED_ATTRS, strip=True)

def render_document_html(source: dict, meta: dict) -> str:
    env = Environment(
        loader=FileSystemLoader(Path(__file__).parent / "templates"),
        autoescape=select_autoescape(["html", "j2"]),
    )
    raw = env.get_template("document.html.j2").render(source=source, meta=meta)
    return sanitize_html(raw)
```

预览返回 `text/html`；导出相同内容并加 `Content-Disposition: attachment`。

- [ ] **步骤 4：跑测试 — 预期 PASS**

- [ ] **步骤 5：提交**

```bash
git commit -am "feat: render interactive HTML preview and export with sanitizer"
```

---

### 任务 7：合规检查单 + 跑批 + 定稿门禁

**文件：**
- 创建：`api/app/models/compliance.py`
- 创建：`api/app/agents/compliance.py`
- 创建：`api/app/compliance/service.py`
- 创建：`api/app/api/compliance.py`
- 创建：`api/app/services/finalize.py`
- 创建：`api/tests/test_compliance.py`

**接口边界：**
- 依赖：PRD `DocumentVersion`、线条检查单
- 产出：`ComplianceRun`，条目 `level: block|warn|info`；`POST /requirements/{id}/compliance/run`；`POST /requirements/{id}/finalize`

- [ ] **步骤 1：编写会失败的测试**

```python
def test_block_prevents_finalize(client, requirement_with_prd, seed_checklist):
    client.post(f"/requirements/{requirement_with_prd}/compliance/run", headers={"X-User-Id": "u1"})
    # stub 返回一条 block
    r = client.post(f"/requirements/{requirement_with_prd}/finalize", headers={"X-User-Id": "u1"})
    assert r.status_code == 400
    assert "block" in r.json()["detail"].lower()

def test_finalize_writes_html_snapshot(client, requirement_ready, monkeypatch):
    # monkeypatch 合规为空 block
    r = client.post(f"/requirements/{requirement_ready}/finalize", headers={"X-User-Id": "u1"})
    assert r.status_code == 200
    assert r.json()["status"] == "finalized"
    assert r.json()["html_snapshot"]
    assert "<script" not in r.json()["html_snapshot"].lower()
```

- [ ] **步骤 2：跑测试 — 预期 FAIL**

- [ ] **步骤 3：实现**

```python
# api/app/services/finalize.py
def finalize_requirement(db, req) -> None:
    if req.status != "compliance_pending":
        raise ValueError("must be compliance_pending")
    latest_run = get_latest_compliance_run(db, req.id)
    if not latest_run:
        raise ValueError("compliance run required")
    if any(i.level == "block" and not i.resolved for i in latest_run.items):
        raise ValueError("unresolved block items")
    prd = get_latest_prd(db, req.id)
    html = render_document_html(prd.source, meta={"title": req.title})
    prd.html_snapshot = html
    prd.status = "confirmed"
    req.status = "finalized"
```

合规 stub：若检查项代码 `MUST_HAVE_RISK` 在正文关键词中缺失 → `block`，否则 `info`。

为每条占位线条种子一份检查单。

- [ ] **步骤 4：跑测试 — 预期 PASS**

- [ ] **步骤 5：提交**

```bash
git commit -am "feat: add compliance pre-check and finalize gate with HTML snapshot"
```

---

### 任务 8：生成 / 检索 / 合规 / 定稿写 AuditLog

**文件：**
- 创建：`api/app/models/audit.py`
- 创建：`api/app/services/audit.py`
- 修改：generate / retrieve / compliance / finalize 调用点
- 创建：`api/tests/test_audit.py`

**接口边界：**
- 产出：`write_audit(db, actor, action, resource_type, resource_id, payload: dict)`

- [ ] **步骤 1：测试定稿会写入审计行**

```python
def test_finalize_writes_audit(client, requirement_ready, db_session):
    client.post(f"/requirements/{requirement_ready}/finalize", headers={"X-User-Id": "u1"})
    rows = db_session.query(AuditLog).filter_by(action="finalize").all()
    assert len(rows) == 1
    assert rows[0].actor == "u1"
```

- [ ] **步骤 2–4：实现、通过、提交**

```bash
git commit -am "feat: audit generate retrieve compliance and finalize actions"
```

---

### 任务 9：搭建 Next.js + shadcn + API 客户端

**文件：**
- 创建：`web/`（`npx create-next-app@15`：TypeScript、App Router、Tailwind、ESLint）
- 添加 shadcn：`npx shadcn@latest init` + 组件 `button`、`select`、`table`、`card`、`tabs`、`badge`
- 创建：`web/src/lib/api.ts`
- 创建：`web/src/app/layout.tsx` 壳与导航

**接口边界：**
- 产出：`apiFetch<T>(path, options)`，附带 `X-User-Id`（localStorage Mock：`pm_user_id=u1`）

- [ ] **步骤 1：脚手架**

```bash
cd /Users/luoh/workspace/gitlab/pm-ai-workbench
npx create-next-app@15 web --typescript --tailwind --eslint --app --src-dir --import-alias "@/*" --use-npm
cd web && npx shadcn@latest init -y
npx shadcn@latest add button select table card tabs badge input textarea dropdown-menu
```

- [ ] **步骤 2：API 客户端**

```ts
// web/src/lib/api.ts
const BASE = process.env.NEXT_PUBLIC_API_BASE ?? "http://localhost:8000"

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers)
  headers.set("Content-Type", "application/json")
  headers.set("X-User-Id", localStorage.getItem("pm_user_id") ?? "u1")
  const res = await fetch(`${BASE}${path}`, { ...init, headers })
  if (!res.ok) {
    const detail = await res.text()
    throw new Error(detail || res.statusText)
  }
  const ct = res.headers.get("content-type") || ""
  if (ct.includes("application/json")) return res.json()
  return (await res.text()) as T
}
```

- [ ] **步骤 3：冒烟 — `npm run build` 成功**

- [ ] **步骤 4：提交**

```bash
git add web && git commit -m "chore: scaffold Next.js workbench with shadcn and API client"
```

---

### 任务 10：业务线条切换器 + 需求池 UI

**文件：**
- 创建：`web/src/components/biz-line-switcher.tsx`
- 创建：`web/src/components/requirement-table.tsx`
- 创建：`web/src/app/requirements/page.tsx`
- 修改：`web/src/app/layout.tsx` / `page.tsx` 重定向到 `/requirements`

- [ ] **步骤 1：实现切换器，调用 `GET /biz-lines` + `PATCH /me/context`**

切换时：若工作区未保存，确认对话框（P0：简单 `window.confirm`）。

- [ ] **步骤 2：需求页 — 列表由服务端按当前线条过滤；新建对话框（title、summary）**

- [ ] **步骤 3：手工检查**

启动 API + `npm run dev`；在 `finance` 下建需求；切到 `smart_product` — 列表不得出现 finance 项。

- [ ] **步骤 4：提交**

```bash
git commit -am "feat: add biz line switcher and requirement pool UI"
```

---

### 任务 11：文档工作区 — 生成、编辑 source、HTML 预览/导出

**文件：**
- 创建：`web/src/components/doc-workspace.tsx`
- 创建：`web/src/components/html-preview.tsx`
- 创建：`web/src/app/requirements/[id]/page.tsx`

- [ ] **步骤 1：详情页 Tab：分析 | PRD | 合规 | 元信息**

- [ ] **步骤 2：生成按钮调用 `POST .../documents/generate`；章节以可编辑 textarea 展示；保存走 `PATCH` 文档 source（若任务 5 未加，补 `PATCH /documents/{vid}`）。

- [ ] **步骤 3：`HtmlPreview` 用 iframe `srcDoc={html}` 拉预览接口；导出从 export 接口下载 blob。

- [ ] **步骤 4：手工：stub 生成 → 预览有目录/折叠 → 导出文件可离线打开。

- [ ] **步骤 5：提交**

```bash
git commit -am "feat: add analysis/PRD workspace with HTML preview and export"
```

---

### 任务 12：合规面板 + 知识库管理 UI

**文件：**
- 创建：`web/src/components/compliance-panel.tsx`
- 创建：`web/src/components/knowledge-browser.tsx`
- 创建：`web/src/app/knowledge/page.tsx`

- [ ] **步骤 1：合规面板列出最近一次跑批结果；block 徽章；存在未处理 block 时禁用定稿（与服务端一致）。**

- [ ] **步骤 2：知识页：列出当前线条 + 公共空间；上传文本文档；设置 pending/published。

- [ ] **步骤 3：手工隔离：在线条 B 发布私有文档；线条 A 检索/生成不得引用。

- [ ] **步骤 4：提交**

```bash
git commit -am "feat: add compliance panel and knowledge admin UI"
```

---

### 任务 13：P0 验收清单脚本 + README

**文件：**
- 创建：`api/tests/test_p0_acceptance.py`
- 修改：`pm-ai-workbench/README.md`

- [ ] **步骤 1：端到端 API 验收测试**

脚本流：设线条 → 建需求 → 种子知识 → 生成分析 → 生成 PRD → 合规 → 处理 block（或 stub 干净）→ 定稿 → 导出 HTML 含 toc 且无 script；跨线条检索负例。

- [ ] **步骤 2：README — 如何启动 postgres + litellm（`docker compose up`）、api（`uvicorn app.main:app --reload`）、web（`npm run dev`），以及环境变量 `PM_AI_GATEWAY_MODE`、`PM_AI_GATEWAY_BASE_URL`、`PM_AI_GATEWAY_MODEL`、`DEEPSEEK_API_KEY`、`NEXT_PUBLIC_API_BASE`。

- [ ] **步骤 3：提交**

```bash
git commit -am "test: add P0 acceptance flow and document runbook"
```

---

### 任务 14：LiteLLM live 适配 + L4 向量挂点

**文件：**
- 修改：`api/app/agents/gateway.py`，对接 LiteLLM live HTTP（`/v1/chat/completions`）
- 确保：`litellm/config.yaml` + compose 中 `litellm` 服务
- 创建：`api/app/knowledge/vector.py`，`retrieve_vector(...)` 抛 `NotImplementedError` 或按开关 `PM_RETRIEVE_MODE=keyword|vector` 空实现

对 LiteLLM 实现 live 模式；CI 默认保持 `stub`。Live 冒烟需在 LiteLLM 环境配置 `DEEPSEEK_API_KEY`（或其他厂商 Key）。

```bash
git commit -am "feat: add live LiteLLM gateway mode and vector retrieve hook"
```

---

## 自检（计划 vs 规格）

| 规格要求 | 对应任务 |
|----------|----------|
| 业务线条混合隔离 + 配置占位 | 2, 4, 10 |
| 轻量需求池 + 状态机 | 3, 10 |
| 文档生成分析/PRD | 5, 11 |
| 可交互 HTML 预览/导出 + 消毒 | 6, 11 |
| 合规预检 + block 门禁 | 7, 12 |
| 知识 L1/L2 + RetrievalLog | 4, 12 |
| 审计 | 8 |
| FastAPI 单体 + Next/shadcn | 1, 9 |
| LiteLLM 网关 + stub/live | 1, 5, 14 |
| 不含 P1/P2+ 范围 | 设计上省略 |
| 定稿 html_snapshot | 7 |
| 跨线条隔离测试 | 4, 13 |

**占位扫描：** Live 路径为 LiteLLM OpenAI 兼容（任务 5/14）；SSO 仍为请求头 Mock — 与规格开放项一致。

**类型一致性：** 状态与路径在各任务对齐（`compliance_pending`、`finalized`、`/me/context`、`X-User-Id`）。

---

## 执行交接

计划已保存：

- 英文：`docs/superpowers/plans/2026-10-21-pm-ai-workbench-p0.md`
- 中文：`docs/superpowers/plans/2026-10-21-pm-ai-workbench-p0.zh.md`

**两种执行方式：**

1. **子智能体驱动（推荐）** — 每任务新开子智能体，任务间评审  
2. **本会话内联执行** — 本会话按 `executing-plans` 检查点推进  

选择哪种方式？
