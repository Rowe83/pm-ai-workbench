# PM AI Workbench P0 Implementation Plan

> **OBSOLETE (2026-10-23):** Do not implement this plan. Use [`2026-10-23-pm-ai-workbench-p0-revision.md`](./2026-10-23-pm-ai-workbench-p0-revision.md) instead (tag model, guided GuideAgent, dual-pane PRD HTML).
>
> **中文版：** [`2026-10-21-pm-ai-workbench-p0.zh.md`](./2026-10-21-pm-ai-workbench-p0.zh.md)
>
> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the P0 PM AI workbench vertical slice: biz-line–scoped requirement pool, analysis/PRD generation with interactive HTML export, compliance pre-check, and knowledge base (metadata retrieval first).

**Architecture:** New sibling repo with FastAPI modular monolith (`api/`) and Next.js App Router workbench (`web/`). All model calls go through `AiGatewayAdapter` → **self-hosted LiteLLM Proxy** (OpenAI-compatible; Deepseek etc. via LiteLLM config; stub mode for CI). Knowledge retrieval enforces `public ∪ currentBizLine`. Documents store structured `source` plus rendered `html_snapshot`.

**Tech Stack:** Next.js 15 + Tailwind CSS + shadcn/ui; Python 3.12 + FastAPI + SQLAlchemy 2 + Alembic + PostgreSQL; **LiteLLM Proxy** as LLM gateway; Jinja2 for HTML render; pytest + httpx; Playwright optional for smoke.

**Spec:** `docs/superpowers/specs/2026-10-21-pm-ai-workbench-p0-design.md` (in msh5news docs tree; keep in sync or copy into the new repo `docs/`).

## Global Constraints

- Frontend: Next.js + Tailwind CSS + shadcn/ui only (no Vue/SoybeanAdmin).
- Backend: FastAPI modular monolith; do not split microservices in P0.
- AI egress: only via `AiGatewayAdapter` → LiteLLM Proxy (`/v1/chat/completions`). No vendor/model lock-in; provider keys live in LiteLLM config only. Business code must not call model SDKs directly.
- Retrieval corpus: published docs in `public ∪ bizLine` only; never silent cross-line hits.
- LLM must not emit executable HTML; `render` module templates + sanitizer only.
- All agent outputs are drafts; `finalized` requires PM confirm and zero unresolved `block` compliance items.
- Biz line list is config-driven (`finance`, `smart_product` placeholders OK).
- Project root for code: `/Users/luoh/workspace/gitlab/pm-ai-workbench/` (create new git repo; do not implement inside `msh5news` Vue app).
- Commits: Conventional Commits (`feat:`, `fix:`, `test:`, `chore:`); no secrets in git.

## File Map (create)

```text
pm-ai-workbench/
├── README.md
├── docker-compose.yml          # postgres + litellm
├── litellm/
│   └── config.yaml             # model list (deepseek etc.)
├── api/
│   ├── pyproject.toml
│   ├── alembic.ini
│   ├── alembic/versions/
│   ├── app/
│   │   ├── main.py
│   │   ├── config.py
│   │   ├── db.py
│   │   ├── deps.py             # current user + biz line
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

### Task 1: Scaffold API repo, config, DB session, health

**Files:**
- Create: `pm-ai-workbench/README.md`
- Create: `pm-ai-workbench/docker-compose.yml`
- Create: `pm-ai-workbench/api/pyproject.toml`
- Create: `pm-ai-workbench/api/app/config.py`
- Create: `pm-ai-workbench/api/app/db.py`
- Create: `pm-ai-workbench/api/app/main.py`
- Create: `pm-ai-workbench/api/tests/test_health.py`

**Interfaces:**
- Consumes: nothing
- Produces: `get_settings()`, `get_db()`, FastAPI app with `GET /health`

- [ ] **Step 1: Create repo root and docker-compose**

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

Also create `litellm/config.yaml` with at least one model alias (e.g. `deepseek-chat` → Deepseek provider). CI keeps `PM_AI_GATEWAY_MODE=stub` and need not start LiteLLM.

- [ ] **Step 2: Write failing health test**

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

- [ ] **Step 3: Run test to verify it fails**

Run: `cd api && pytest tests/test_health.py -v`  
Expected: FAIL (module/app missing)

- [ ] **Step 4: Implement minimal app**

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
    ai_gateway_model: str = "deepseek-chat"  # LiteLLM model alias; not vendor-locked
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

- [ ] **Step 5: Run test to verify it passes**

Run: `cd api && pip install -e ".[dev]" && pytest tests/test_health.py -v`  
Expected: PASS

- [ ] **Step 6: Commit**

```bash
cd /Users/luoh/workspace/gitlab/pm-ai-workbench
git init
git add README.md docker-compose.yml api
git commit -m "chore: scaffold FastAPI health endpoint and postgres compose"
```

---

### Task 2: BizLine models, seed, list API, current context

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
- Produces: `BizLine`, `UserBizLine`; `GET /biz-lines`; `GET/PATCH /me/context` with header `X-User-Id` (P0 mock auth)

- [ ] **Step 1: Write failing tests**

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

- [ ] **Step 2: Run tests — expect FAIL**

Run: `pytest api/tests/test_biz_lines.py -v`  
Expected: FAIL (routes missing)

- [ ] **Step 3: Implement models + deps + routes**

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

Wire `GET /biz-lines` (only lines user can access), `GET /me/context`, `PATCH /me/context` validating `UserBizLine`. In `conftest.py` create tables, seed `finance` / `smart_product`, grant `u1` both lines.

- [ ] **Step 4: Run tests — expect PASS**

Run: `pytest api/tests/test_biz_lines.py -v`

- [ ] **Step 5: Commit**

```bash
git add api
git commit -m "feat: add biz line model, seed, and user context API"
```

---

### Task 3: Requirement CRUD + status state machine

**Files:**
- Create: `api/app/models/requirement.py`
- Create: `api/app/schemas/requirement.py`
- Create: `api/app/services/requirements.py`
- Create: `api/app/api/requirements.py`
- Create: `api/tests/test_requirements.py`

**Interfaces:**
- Consumes: `get_current_biz_line`, `get_user_id`
- Produces: `Requirement` with statuses `draft|analyzing|prd_drafting|compliance_pending|finalized`; transitions via `POST /requirements/{id}/transition`

Allowed transitions map:

```python
ALLOWED = {
    "draft": {"analyzing"},
    "analyzing": {"prd_drafting", "draft"},
    "prd_drafting": {"compliance_pending", "analyzing"},
    "compliance_pending": {"prd_drafting", "finalized"},
    "finalized": set(),  # revisions handled in Task 8 via new version
}
```

- [ ] **Step 1: Write failing tests**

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

- [ ] **Step 2: Run — expect FAIL**

- [ ] **Step 3: Implement model + service + router**

```python
# api/app/services/requirements.py (core)
def transition(req, to_status: str) -> None:
    allowed = ALLOWED.get(req.status, set())
    if to_status not in allowed:
        raise ValueError(f"cannot transition {req.status} -> {to_status}")
    req.status = to_status
```

Map `ValueError` → HTTP 400. List endpoint filters by current biz line only.

- [ ] **Step 4: Run — expect PASS**

- [ ] **Step 5: Commit**

```bash
git commit -am "feat: add requirement pool CRUD and status transitions"
```

---

### Task 4: Knowledge spaces, docs, L2 retrieve + IsolationLog

**Files:**
- Create: `api/app/models/knowledge.py`
- Create: `api/app/knowledge/retrieve.py`
- Create: `api/app/api/knowledge.py`
- Create: `api/tests/test_knowledge_retrieve.py`

**Interfaces:**
- Consumes: `BizLine`, published `KnowledgeDoc`
- Produces: `retrieve(db, biz_line_id, query, limit) -> list[Chunk]`; `POST /knowledge/retrieve`; `RetrievalLog` rows

- [ ] **Step 1: Write failing cross-line isolation test**

```python
def test_retrieve_never_returns_other_line_private_docs(client, seed_knowledge):
    """finance context must not see smart_product private published doc."""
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
    assert "公共写作规范" in titles  # public space
```

- [ ] **Step 2: Run — expect FAIL**

- [ ] **Step 3: Implement retrieve**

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
    # Hard assert: no hit outside allowed spaces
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

Also implement CRUD for spaces/docs with `pending|published` and biz-line admin checks (editor can upload; publish requires editor+).

- [ ] **Step 4: Run — expect PASS**

- [ ] **Step 5: Commit**

```bash
git commit -am "feat: add knowledge spaces and biz-line-scoped retrieve"
```

---

### Task 5: AiGatewayAdapter + DocGenAgent

**Files:**
- Create: `api/app/agents/gateway.py`
- Create: `api/app/agents/doc_gen.py`
- Create: `api/app/models/document.py`
- Create: `api/app/api/documents.py`
- Create: `api/tests/test_doc_gen.py`

**Interfaces:**
- Consumes: `retrieve()`, `Requirement`
- Produces: `DocumentVersion(source: dict, type: analysis|prd, status: draft)`; `POST /requirements/{id}/documents/generate`

- [ ] **Step 1: Write failing test (stub gateway)**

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

- [ ] **Step 2: Run — expect FAIL**

- [ ] **Step 3: Implement stub + live gateway and doc gen**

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
        # live: POST {base_url}/v1/chat/completions (LiteLLM OpenAI-compatible)
        # body: model=settings.ai_gateway_model, messages=[system,user], response_format json if supported
        # parse assistant content as JSON object only
```

```python
# api/app/agents/doc_gen.py
def generate_document(db, *, requirement, doc_type: str, user_hint: str, biz_line_id: str) -> dict:
    chunks = retrieve(db, biz_line_id=biz_line_id, query=requirement.title, requirement_id=requirement.id)
    context = "\n\n".join(f"[{c.title}]\n{c.content[:1000]}" for c in chunks)
    system = "You are a PM assistant. Return JSON with key sections: [{id,title,body}]."
    user = f"type={doc_type}\ntitle={requirement.title}\nsummary={requirement.summary}\nhint={user_hint}\nknowledge:\n{context}"
    source = AiGatewayAdapter(get_settings()).chat_json(system=system, user=user)
    # persist DocumentVersion status=draft
    return source
```

On success, if `doc_type==analysis` and req.status==`draft`, transition to `analyzing`; if `prd`, allow from `analyzing`/`prd_drafting` → `prd_drafting`.

- [ ] **Step 4: Run — expect PASS**

- [ ] **Step 5: Commit**

```bash
git commit -am "feat: add DocGenAgent with stub AI gateway"
```

---

### Task 6: HTML render, sanitize, preview + export

**Files:**
- Create: `api/app/render/html.py`
- Create: `api/app/render/templates/document.html.j2`
- Create: `api/tests/test_render_html.py`
- Modify: `api/app/api/documents.py`

**Interfaces:**
- Consumes: `DocumentVersion.source`
- Produces: `render_document_html(source, meta) -> str`; `GET .../preview-html`; `GET .../export-html`

- [ ] **Step 1: Write failing sanitizer test**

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

- [ ] **Step 2: Run — expect FAIL**

- [ ] **Step 3: Implement Jinja template + bleach**

Template requirements: `#toc` links, collapsible `<details>` per section, inline minimal JS for expand-all only (no external URL), print CSS.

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

Preview returns `text/html`; export same plus `Content-Disposition: attachment`.

- [ ] **Step 4: Run — expect PASS**

- [ ] **Step 5: Commit**

```bash
git commit -am "feat: render interactive HTML preview and export with sanitizer"
```

---

### Task 7: Compliance checklist + run + block gate wiring

**Files:**
- Create: `api/app/models/compliance.py`
- Create: `api/app/agents/compliance.py`
- Create: `api/app/compliance/service.py`
- Create: `api/app/api/compliance.py`
- Create: `api/app/services/finalize.py`
- Create: `api/tests/test_compliance.py`

**Interfaces:**
- Consumes: PRD `DocumentVersion`, checklist for biz line
- Produces: `ComplianceRun` with items `level: block|warn|info`; `POST /requirements/{id}/compliance/run`; `POST /requirements/{id}/finalize`

- [ ] **Step 1: Write failing tests**

```python
def test_block_prevents_finalize(client, requirement_with_prd, seed_checklist):
    client.post(f"/requirements/{requirement_with_prd}/compliance/run", headers={"X-User-Id": "u1"})
    # stub returns one block
    r = client.post(f"/requirements/{requirement_with_prd}/finalize", headers={"X-User-Id": "u1"})
    assert r.status_code == 400
    assert "block" in r.json()["detail"].lower()

def test_finalize_writes_html_snapshot(client, requirement_ready, monkeypatch):
    # monkeypatch compliance to empty blocks
    r = client.post(f"/requirements/{requirement_ready}/finalize", headers={"X-User-Id": "u1"})
    assert r.status_code == 200
    assert r.json()["status"] == "finalized"
    assert r.json()["html_snapshot"]
    assert "<script" not in r.json()["html_snapshot"].lower()
```

- [ ] **Step 2: Run — expect FAIL**

- [ ] **Step 3: Implement**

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

Compliance stub: if checklist item code `MUST_HAVE_RISK` present in body keywords miss → `block`, else `info`.

Seed one checklist per placeholder line.

- [ ] **Step 4: Run — expect PASS**

- [ ] **Step 5: Commit**

```bash
git commit -am "feat: add compliance pre-check and finalize gate with HTML snapshot"
```

---

### Task 8: AuditLog on generate / retrieve / compliance / finalize

**Files:**
- Create: `api/app/models/audit.py`
- Create: `api/app/services/audit.py`
- Modify: generate / retrieve / compliance / finalize call sites
- Create: `api/tests/test_audit.py`

**Interfaces:**
- Produces: `write_audit(db, actor, action, resource_type, resource_id, payload: dict)`

- [ ] **Step 1: Test that finalize creates audit row**

```python
def test_finalize_writes_audit(client, requirement_ready, db_session):
    client.post(f"/requirements/{requirement_ready}/finalize", headers={"X-User-Id": "u1"})
    rows = db_session.query(AuditLog).filter_by(action="finalize").all()
    assert len(rows) == 1
    assert rows[0].actor == "u1"
```

- [ ] **Step 2–4: Implement, pass, commit**

```bash
git commit -am "feat: audit generate retrieve compliance and finalize actions"
```

---

### Task 9: Scaffold Next.js + shadcn + API client

**Files:**
- Create: `web/` via `npx create-next-app@15` (TypeScript, App Router, Tailwind, ESLint)
- Add shadcn: `npx shadcn@latest init` + components `button`, `select`, `table`, `card`, `tabs`, `badge`
- Create: `web/src/lib/api.ts`
- Create: `web/src/app/layout.tsx` shell with nav

**Interfaces:**
- Produces: `apiFetch<T>(path, options)` attaching `X-User-Id` from localStorage mock `pm_user_id=u1`

- [ ] **Step 1: Scaffold app**

```bash
cd /Users/luoh/workspace/gitlab/pm-ai-workbench
npx create-next-app@15 web --typescript --tailwind --eslint --app --src-dir --import-alias "@/*" --use-npm
cd web && npx shadcn@latest init -y
npx shadcn@latest add button select table card tabs badge input textarea dropdown-menu
```

- [ ] **Step 2: API client**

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

- [ ] **Step 3: Smoke — `npm run build` succeeds**

- [ ] **Step 4: Commit**

```bash
git add web && git commit -m "chore: scaffold Next.js workbench with shadcn and API client"
```

---

### Task 10: BizLine switcher + requirement pool UI

**Files:**
- Create: `web/src/components/biz-line-switcher.tsx`
- Create: `web/src/components/requirement-table.tsx`
- Create: `web/src/app/requirements/page.tsx`
- Modify: `web/src/app/layout.tsx` / `page.tsx` redirect to `/requirements`

- [ ] **Step 1: Implement switcher calling `GET /biz-lines` + `PATCH /me/context`**

On change: confirm dialog if workspace dirty (P0: simple `window.confirm`).

- [ ] **Step 2: Requirements page — list filtered by server current line; create dialog (title, summary)**

- [ ] **Step 3: Manual check**

Run API + `npm run dev`; create requirement under `finance`; switch to `smart_product` — list must not show finance item.

- [ ] **Step 4: Commit**

```bash
git commit -am "feat: add biz line switcher and requirement pool UI"
```

---

### Task 11: Doc workspace — generate, edit source, HTML preview/export

**Files:**
- Create: `web/src/components/doc-workspace.tsx`
- Create: `web/src/components/html-preview.tsx`
- Create: `web/src/app/requirements/[id]/page.tsx`

- [ ] **Step 1: Detail page tabs: Analysis | PRD | Compliance | Meta**

- [ ] **Step 2: Generate buttons call `POST .../documents/generate`; show sections as editable textareas; save via `PATCH` document source endpoint (add if missing in Task 5: `PATCH /documents/{vid}`).

- [ ] **Step 3: `HtmlPreview` iframe `srcDoc={html}` from preview endpoint; Export downloads blob from export endpoint.

- [ ] **Step 4: Manual: stub generate → preview shows TOC/collapse → export file opens offline.

- [ ] **Step 5: Commit**

```bash
git commit -am "feat: add analysis/PRD workspace with HTML preview and export"
```

---

### Task 12: Compliance panel + knowledge admin UI

**Files:**
- Create: `web/src/components/compliance-panel.tsx`
- Create: `web/src/components/knowledge-browser.tsx`
- Create: `web/src/app/knowledge/page.tsx`

- [ ] **Step 1: Compliance panel lists latest run items; block badge; Finalize button disabled while unresolved blocks exist (mirror server).**

- [ ] **Step 2: Knowledge page: list spaces for current line + public; upload text doc; set pending/published.

- [ ] **Step 3: Manual isolation: publish private doc on line B; retrieve/generate on line A must not cite it.

- [ ] **Step 4: Commit**

```bash
git commit -am "feat: add compliance panel and knowledge admin UI"
```

---

### Task 13: P0 acceptance checklist script + README

**Files:**
- Create: `api/tests/test_p0_acceptance.py`
- Modify: `pm-ai-workbench/README.md`

- [ ] **Step 1: End-to-end API acceptance test**

Scripted flow: set line → create req → seed knowledge → generate analysis → generate prd → compliance → resolve blocks (or stub clean) → finalize → export HTML contains toc and no script tags; cross-line retrieve negative case.

- [ ] **Step 2: README — how to run postgres + litellm (`docker compose up`), api (`uvicorn app.main:app --reload`), web (`npm run dev`), env vars `PM_AI_GATEWAY_MODE`, `PM_AI_GATEWAY_BASE_URL`, `PM_AI_GATEWAY_MODEL`, `DEEPSEEK_API_KEY`, `NEXT_PUBLIC_API_BASE`.

- [ ] **Step 3: Commit**

```bash
git commit -am "test: add P0 acceptance flow and document runbook"
```

---

### Task 14: Live LiteLLM adapter + L4 vector hook point

**Files:**
- Modify: `api/app/agents/gateway.py` for live HTTP to LiteLLM (`/v1/chat/completions`)
- Ensure: `litellm/config.yaml` + compose `litellm` service
- Create: `api/app/knowledge/vector.py` with `retrieve_vector(...)` raising `NotImplementedError` or no-op behind flag `PM_RETRIEVE_MODE=keyword|vector`

Implement live mode against LiteLLM; keep `stub` default for CI. Live smoke needs `DEEPSEEK_API_KEY` (or other provider key) in LiteLLM env.

```bash
git commit -am "feat: add live LiteLLM gateway mode and vector retrieve hook"
```

---

## Self-Review (plan vs spec)

| Spec requirement | Task |
|------------------|------|
| Biz line hybrid isolation + config placeholders | 2, 4, 10 |
| Light requirement pool + state machine | 3, 10 |
| Doc gen analysis/PRD | 5, 11 |
| Interactive HTML preview/export + sanitize | 6, 11 |
| Compliance pre-check + block gate | 7, 12 |
| Knowledge L1/L2 + RetrievalLog | 4, 12 |
| Audit | 8 |
| FastAPI monolith + Next/shadcn | 1, 9 |
| LiteLLM gateway + stub/live | 1, 5, 14 |
| No P1/P2+ scope | omitted by design |
| Finalize html_snapshot | 7 |
| Cross-line isolation test | 4, 13 |

**Placeholder scan:** Live path is LiteLLM OpenAI-compatible (Task 5/14); SSO remains header mock — matches spec open items.

**Type consistency:** statuses and paths aligned across tasks (`compliance_pending`, `finalized`, `/me/context`, `X-User-Id`).

---

## Execution Handoff

Plan complete and saved to:
- EN: `docs/superpowers/plans/2026-10-21-pm-ai-workbench-p0.md`
- ZH: `docs/superpowers/plans/2026-10-21-pm-ai-workbench-p0.zh.md`

**Two execution options:**

1. **Subagent-Driven (recommended)** — fresh subagent per task, review between tasks  
2. **Inline Execution** — execute tasks in this session with executing-plans checkpoints  

Which approach?
