# Knowledge Retrieval Upgrade (Wave K.R) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add Markdown title-tree chunking, pgvector-ready embeddings, hybrid retrieve (keyword ∪ vector → RRF → Adapter.rerank), and library UI hit snippets on top of existing LibraryItem corpus auth.

**Architecture:** Keep `library_items` as the document source of truth. New `library_chunks` rows hold text + embeddings. `AiGatewayAdapter.embed` / `rerank` are the sole egress (stub for CI). `POST /library/retrieve` defaults to `hybrid` and returns item hits with best-chunk fields. Library page search calls retrieve and renders chunk snippets; browse/list remains `GET /library/items`.

**Tech Stack:** FastAPI · SQLAlchemy 2 · Alembic · PostgreSQL 16 (+ `vector` extension on PG; JSON embedding storage for SQLite unit tests) · httpx · Next.js / TypeScript · vitest / pytest

**Spec:** [`../specs/2026-11-11-knowledge-retrieval-upgrade-design.md`](../specs/2026-11-11-knowledge-retrieval-upgrade-design.md)

## Global Constraints

- Sole LLM egress: `AiGatewayAdapter` only; never call vendor SDKs from retrieve/index code
- Corpus auth unchanged: `need.biz_line ∪ public`; assert no cross-kb hits
- Do not create `kb_documents`; do not vectorize archived Need projections this wave
- No Feishu sync, PDF/Word parsers, Chat-with-KB, or Agent auto-inject (P.8)
- This repo uses **human Pass before next task**; after each task’s commit, stop for Pass unless the user said otherwise
- Front-end: no `any`; Tailwind + existing library components only
- Default embed dim: `PM_AI_EMBED_DIM=1024`

---

## File map

| Path | Responsibility |
|------|----------------|
| `api/alembic/versions/20261111_0006_library_chunks.py` | `vector` extension (PG), item index fields, `library_chunks` |
| `api/app/models/library.py` | `IndexStatus`, `LibraryChunk`, `RetrievalMode.hybrid`, item fields |
| `api/app/config.py` | embed/rerank settings |
| `api/app/knowledge/chunking.py` | title-tree + markdown block split (pure functions) |
| `api/app/knowledge/indexing.py` | reindex item: chunk → embed → persist |
| `api/app/knowledge/rrf.py` | Reciprocal Rank Fusion |
| `api/app/knowledge/retrieve.py` | hybrid/vector/keyword retrieve + degrade |
| `api/app/agents/gateway.py` | `embed()`, `rerank()` |
| `api/app/api/v1/library.py` | reindex route; retrieve response fields; trigger index on write |
| `api/app/schemas/library.py` | hit extensions, reindex out, index_status on item |
| `api/tests/test_chunking.py` | chunker unit tests |
| `api/tests/test_gateway_embed.py` | stub embed/rerank |
| `api/tests/test_retrieve_hybrid.py` | hybrid + degrade + cross-kb |
| `web/src/lib/library/client.ts` | `retrieveLibrary`, types |
| `web/src/components/library/library-view.tsx` | search → retrieve when `q` set |
| `web/src/components/library/library-item-list.tsx` | show hit chunk line |
| `.env.example` | embed/rerank env keys |

---

### Task K.R.1: Schema — index fields + `library_chunks`

**Files:**
- Create: `api/alembic/versions/20261111_0006_library_chunks.py`
- Modify: `api/app/models/library.py`
- Modify: `api/app/models/__init__.py` (export `LibraryChunk` if needed)
- Modify: `api/app/config.py`
- Modify: `.env.example`
- Test: `api/tests/test_library_chunks_model.py`

**Interfaces:**
- Produces: `IndexStatus` enum; `LibraryItem.index_status|index_error|indexed_at`; `LibraryChunk` model with `embedding: list[float]` (JSON column for SQLite + PG portability); settings `pm_ai_embed_dim` (default 1024), `pm_ai_embed_model`, `pm_ai_rerank_path`, optional embed/rerank base/key overrides
- Consumes: existing `library_items` table

- [ ] **Step 1: Write the failing model test**

```python
# api/tests/test_library_chunks_model.py
from sqlalchemy import select
from app.models.library import IndexStatus, LibraryChunk, LibraryItem

def test_library_item_has_index_status(db_session):
    item = db_session.scalars(select(LibraryItem).limit(1)).first()
    assert item is not None
    assert item.index_status in {
        IndexStatus.pending,
        IndexStatus.indexing,
        IndexStatus.ready,
        IndexStatus.failed,
    }

def test_can_insert_chunk_with_embedding(db_session):
    item = db_session.scalars(select(LibraryItem).limit(1)).first()
    chunk = LibraryChunk(
        library_item_id=item.id,
        chunk_index=0,
        content="验证码频控 10 次/日",
        token_estimate=8,
        metadata_={"heading_path": ["短信"]},
        embedding=[0.0] * 8,  # short vector OK in unit test; prod dim from settings
    )
    db_session.add(chunk)
    db_session.commit()
    rows = list(db_session.scalars(select(LibraryChunk).where(LibraryChunk.library_item_id == item.id)))
    assert len(rows) == 1
    assert rows[0].content.startswith("验证码")
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd api && python -m pytest tests/test_library_chunks_model.py -v`  
Expected: FAIL (`IndexStatus` / `LibraryChunk` missing)

- [ ] **Step 3: Implement model + migration + config**

Add to `LibraryItem` (and Alembic `0006`):

```python
class IndexStatus(str, enum.Enum):
    pending = "pending"
    indexing = "indexing"
    ready = "ready"
    failed = "failed"

# on LibraryItem:
index_status: Mapped[IndexStatus] = mapped_column(..., default=IndexStatus.pending)
index_error: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
indexed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)

class LibraryChunk(Base):
    __tablename__ = "library_chunks"
    id: Mapped[uuid.UUID] = ...
    library_item_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("library_items.id", ondelete="CASCADE"), ...)
    chunk_index: Mapped[int]
    content: Mapped[str] = mapped_column(Text)
    token_estimate: Mapped[int] = mapped_column(Integer, default=0)
    metadata_: Mapped[dict] = mapped_column("metadata", JSON, default=dict)
    embedding: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    # unique (library_item_id, chunk_index)
```

Migration notes:
- `CREATE EXTENSION IF NOT EXISTS vector` **only** when dialect is PostgreSQL (guard with `op.get_bind().dialect.name`)
- On PostgreSQL, optionally add a generated/`vector` column later; **this task stores JSON embeddings** so SQLite tests keep working. Document in migration docstring that production ANN index can be added when dim is stable (HNSW on a native vector column in a follow-up if needed). For K.R.4 vector search, use SQLAlchemy JSON load + in-process cosine for SQLite tests; on PG prefer `<=>` if native vector column is added in same migration as `Vector(dim)` — **choose JSON-everywhere for K.R.1** to unblock tests; K.R.4 implements cosine in Python over loaded embeddings (acceptable at seed scale). If you add native `vector` on PG in this migration, keep JSON mirror or dual-write; simplest: **JSON only this wave**.

Config additions:

```python
pm_ai_embed_dim: int = 1024
pm_ai_embed_model: str = ""
pm_ai_embed_path: str = "/v1/embeddings"
pm_ai_rerank_path: str = "/v1/rerank"
pm_ai_embed_base_url: str = ""
pm_ai_embed_api_key: str = ""
pm_ai_rerank_base_url: str = ""
pm_ai_rerank_api_key: str = ""
```

Update `.env.example` accordingly. Add `hybrid = "hybrid"` to `RetrievalMode`.

- [ ] **Step 4: Run migration + tests**

```bash
cd api && alembic upgrade head
python -m pytest tests/test_library_chunks_model.py tests/test_library.py -q
```

Expected: PASS (existing library tests still green; new model tests green)

- [x] **Step 5: Commit**

```bash
git add api/alembic/versions/20261111_0006_library_chunks.py api/app/models/library.py api/app/models/__init__.py api/app/config.py api/tests/test_library_chunks_model.py .env.example
git commit -m "feat(api): add library_chunks and item index_status fields"
```

- [x] **Step 6: Stop for human Pass**（Pass · `c74158b` + embed_path）

---

### Task K.R.2: Chunking + reindex pipeline

**Files:**
- Create: `api/app/knowledge/chunking.py`
- Create: `api/app/knowledge/indexing.py`
- Modify: `api/app/api/v1/library.py` (call reindex after create/upload/patch; add `POST /items/{id}/reindex`)
- Modify: `api/app/schemas/library.py` (`ReindexOut`, optional `index_status` on `LibraryItemOut`)
- Modify: `api/app/services/library_query.py` (`serialize_item` include index fields)
- Test: `api/tests/test_chunking.py`, `api/tests/test_indexing.py`

**Interfaces:**
- Consumes: `LibraryItem`, `LibraryChunk`, `get_ai_gateway().embed` (stub may not exist yet — **inject embed callable**; K.R.2 uses a local stub embed `lambda texts: [[0.0]*dim]*len(texts)` until K.R.3, OR implement minimal stub embed in gateway in this task’s Step 3 if preferred; **plan requires gateway stub embed in K.R.3 — for K.R.2 use injectable `embed_fn` defaulting to zero-vectors of `pm_ai_embed_dim`**)
- Produces:
  - `chunk_markdown(text: str, *, max_tokens: int = 800, overlap_tokens: int = 80) -> list[dict]` each `{content, heading_path, token_estimate}`
  - `reindex_library_item(db, item_id, *, embed_fn) -> LibraryItem`

- [x] **Step 1: Failing chunking tests**

```python
# api/tests/test_chunking.py
from app.knowledge.chunking import chunk_markdown

def test_heading_tree_keeps_sections():
    text = "# 支付\n\n退款需二次确认。\n\n## 频控\n\n单号码 10 次/日。\n"
    chunks = chunk_markdown(text)
    assert len(chunks) >= 2
    assert any("频控" in c["heading_path"] for c in chunks)
    assert any("10 次" in c["content"] for c in chunks)

def test_does_not_split_mid_sentence_on_small_text():
    text = "验证码框在手机号校验通过后才可点击。"
    chunks = chunk_markdown(text)
    assert len(chunks) == 1
    assert chunks[0]["content"] == text
```

- [x] **Step 2: Run — expect FAIL**

`python -m pytest tests/test_chunking.py -v`

- [x] **Step 3: Implement `chunk_markdown`**

Algorithm:
1. Split lines; track current `heading_path` on `#`/`##`/`###`
2. Accumulate paragraphs (blank-line separated) into blocks tagged with path
3. If block token estimate (`max(1, len(text)//4)`) > `max_tokens`, split on `\n\n` then sentences `[。！？.!?]` with `overlap_tokens`
4. Return ordered list

- [x] **Step 4: Failing indexing test**

```python
def test_reindex_replaces_chunks(db_session, monkeypatch):
    from app.models.library import LibraryItem, LibraryChunk
    from app.knowledge.indexing import reindex_library_item
    from sqlalchemy import select, func

    item = db_session.scalars(select(LibraryItem).where(LibraryItem.title.ilike("%短信%"))).first()
    item.body_text = "# 短信\n\n单号码频控 10 次/日。\n\n## 超限\n\n返回 429。"
    db_session.commit()

    def fake_embed(texts):
        return [[float(i + 1)] + [0.0] * 7 for i, _ in enumerate(texts)]

    reindex_library_item(db_session, item.id, embed_fn=fake_embed)
    db_session.refresh(item)
    assert item.index_status.value == "ready"
    count = db_session.scalar(select(func.count()).select_from(LibraryChunk).where(LibraryChunk.library_item_id == item.id))
    assert count >= 1

    item.body_text = "仅一段。"
    db_session.commit()
    reindex_library_item(db_session, item.id, embed_fn=fake_embed)
    count2 = db_session.scalar(select(func.count()).select_from(LibraryChunk).where(LibraryChunk.library_item_id == item.id))
    assert count2 == 1
```

- [x] **Step 5: Implement `reindex_library_item` + wire API**

```python
def reindex_library_item(db, item_id, *, embed_fn) -> LibraryItem:
    item = db.get(LibraryItem, item_id)
    if item is None:
        raise KeyError(item_id)
    item.index_status = IndexStatus.indexing
    item.index_error = None
    db.flush()
    # delete old chunks
    db.query(LibraryChunk).filter_by(library_item_id=item.id).delete()
    source = (item.body_text or item.snippet or "").strip()
    if not source:
        item.index_status = IndexStatus.ready
        item.indexed_at = datetime.now(timezone.utc)
        db.commit(); db.refresh(item); return item
    parts = chunk_markdown(source)
    vectors = embed_fn([p["content"] for p in parts])
    for i, (part, vec) in enumerate(zip(parts, vectors)):
        db.add(LibraryChunk(...))
    item.index_status = IndexStatus.ready
    item.indexed_at = datetime.now(timezone.utc)
    db.commit(); db.refresh(item); return item
```

On exception: set `failed` + `index_error`, commit, re-raise or return item.

API: after successful create/upload/patch (when body/snippet/status published changes), call reindex with temporary zero-embed or skip embed until K.R.3 — **call reindex with zero-vector embed_fn in K.R.2**; K.R.3 swaps to gateway.

Add:

```python
@router.post("/items/{item_id}/reindex")
def reindex_item(...): ...
```

- [x] **Step 6: Run tests**

`python -m pytest tests/test_chunking.py tests/test_indexing.py tests/test_library.py -q`  
Expected: PASS

- [x] **Step 7: Commit**

```bash
git commit -m "feat(api): add markdown chunking and library item reindex"
```

- [x] **Step 8: Stop for human Pass**（Pass）

---

### Task K.R.3: Adapter `embed` + `rerank`

**Files:**
- Modify: `api/app/agents/gateway.py`
- Modify: `api/app/knowledge/indexing.py` (default `embed_fn=get_ai_gateway().embed`)
- Modify: `api/tests/test_gateway.py` or Create: `api/tests/test_gateway_embed.py`

**Interfaces:**
- Produces:
  - `AiGatewayAdapter.embed(texts: list[str]) -> list[list[float]]` length = `pm_ai_embed_dim`
  - `AiGatewayAdapter.rerank(query: str, documents: list[str]) -> list[dict]` each `{index: int, score: float}` sorted best-first
- Consumes: settings embed/rerank URLs; `mode` stub|live

- [x] **Step 1: Failing tests**

```python
def test_stub_embed_is_deterministic_and_dim():
    g = AiGatewayAdapter(Settings(pm_ai_gateway_mode="stub", pm_ai_embed_dim=16))
    a = g.embed(["验证码频控"])
    b = g.embed(["验证码频控"])
    assert a == b
    assert len(a[0]) == 16
    # L2 norm ~ 1
    import math
    assert abs(math.sqrt(sum(x*x for x in a[0])) - 1.0) < 1e-5

def test_stub_rerank_prefers_overlap():
    g = AiGatewayAdapter(Settings(pm_ai_gateway_mode="stub"))
    order = g.rerank("验证码 频控", ["无关天气", "短信验证码频控 10 次"])
    assert order[0]["index"] == 1
```

- [x] **Step 2: Run — expect FAIL**

- [x] **Step 3: Implement stub + live**

Stub embed: sha256 of text → expand to `dim` floats → L2 normalize.  
Stub rerank: score = overlap of whitespace/CJK bigrams.  
Live embed: `POST {embed_base or gateway_base}{pm_ai_embed_path}` (default `/v1/embeddings`) with model `pm_ai_embed_model or gateway_model`.  
Live rerank: `POST {rerank_base or gateway_base}{pm_ai_rerank_path}` with body `{query, documents}`; map response to `{index, score}`; on HTTP error raise `AiGatewayError("GATEWAY_RERANK", ...)`.

Wire indexing default:

```python
embed_fn = embed_fn or (lambda texts: get_ai_gateway().embed(texts))
```

- [x] **Step 4: Tests PASS**

`python -m pytest tests/test_gateway_embed.py tests/test_indexing.py -q`

- [x] **Step 5: Commit**

```bash
git commit -m "feat(api): add AiGatewayAdapter embed and rerank"
```

- [x] **Step 6: Stop for human Pass**（Pass）

---

### Task K.R.4: Hybrid retrieve + RRF + degrade

**Files:**
- Create: `api/app/knowledge/rrf.py`
- Modify: `api/app/knowledge/retrieve.py`
- Modify: `api/app/api/v1/library.py` (default modes hybrid; extended hits)
- Modify: `api/app/schemas/library.py` (`RetrieveHit` optional chunk fields; `degraded`)
- Modify: `api/tests/test_retrieve.py` (keep old cases)
- Create: `api/tests/test_retrieve_hybrid.py`

**Interfaces:**
- Consumes: chunks in corpus; `embed`; `rerank`; `effective_corpus_stmt` / `assert_hits_in_corpus`
- Produces: `retrieve(...) -> tuple[list[RetrieveHitDict], uuid.UUID, mode, degraded|None]`  
  where hit dict includes item fields + `chunk_id`, `chunk_content`, `heading_path`, `score`

- [x] **Step 1: RRF unit test + hybrid stub test (fail first)**

```python
# rrf.py
def reciprocal_rank_fusion(rank_lists: list[list[str]], *, k: int = 60) -> list[str]:
    scores = {}
    for ranks in rank_lists:
        for i, key in enumerate(ranks):
            scores[key] = scores.get(key, 0.0) + 1.0 / (k + i + 1)
    return [k for k, _ in sorted(scores.items(), key=lambda kv: (-kv[1], kv[0]))]
```

Hybrid test setup: insert item+chunks with stub embed via reindex; call retrieve `mode=hybrid` with `need` on that biz; assert hit has `chunk_content` containing distinctive token; assert cross-biz item never appears (reuse existing fixture pattern from `test_retrieve.py`).

Degrade test: monkeypatch `embed` to raise `AiGatewayError`; expect hits still returned and `degraded=="embed"`.

- [x] **Step 2: Implement hybrid path**

```text
resolved = resolve_biz_line_id(...)
corpus item ids = published items in effective corpus
keyword: ILIKE on LibraryChunk.content joined to corpus → ranked chunk ids
vector: embed(query); load candidate chunks (corpus ∩ index_status=ready); cosine sort → ranked ids
if vector branch fails: degraded=embed; keyword-only
rrf merge → top candidates (e.g. 20)
rerank documents=chunk.content → top_k; on fail degraded=rerank keep RRF order
map chunks → items (one hit per item, best chunk); assert_hits_in_corpus
write RetrievalLog with mode=hybrid (extend enum), hit_ids item ids
```

Cosine in Python:

```python
def cosine(a, b):
    # guard zero vectors
    ...
```

Default request `modes` → `["hybrid"]` in schema.

Keep keyword mode aggregating from chunks when present, else item title/snippet/body (compat).

- [x] **Step 3: Run**

`python -m pytest tests/test_retrieve.py tests/test_retrieve_hybrid.py -q`  
Expected: PASS

- [x] **Step 4: Commit**

```bash
git commit -m "feat(api): hybrid library retrieve with RRF and rerank"
```

- [x] **Step 5: Stop for human Pass**（Pass）

---

### Task K.R.5: Library UI — search via hybrid retrieve

**Files:**
- Modify: `web/src/lib/library/types.ts`
- Modify: `web/src/lib/library/client.ts`
- Modify: `web/src/lib/library/map.ts` (map retrieve hit → view item + `hitSnippet?`)
- Modify: `web/src/components/library/library-view.tsx`
- Modify: `web/src/components/library/library-item-list.tsx`
- Test: `web/src/lib/library/map.test.ts` (extend)

**Interfaces:**
- Consumes: `POST /api/v1/library/retrieve`
- Produces: UI shows `命中：{chunk_content truncated}` under DocCard when `hitSnippet` set

- [x] **Step 1: Failing map test**

```typescript
it("maps retrieve hit chunk into hitSnippet", () => {
  const view = mapRetrieveHit({
    id: "...",
    title: "短信服务商接口文档",
    snippet: "…",
    chunk_content: "单号码频控 10 次/日",
    // ...required fields
  })
  expect(view.hitSnippet).toContain("频控")
})
```

- [x] **Step 2: Implement client + map**

```typescript
export const retrieveLibrary = (body: {
  query: string
  biz_line_id?: string | null
  need_id?: string | null
  top_k?: number
  modes?: string[]
}) => apiFetch<RetrieveResponse>("/api/v1/library/retrieve", {
  method: "POST",
  body: JSON.stringify({ modes: ["hybrid"], top_k: 20, ...body }),
})
```

- [x] **Step 3: Wire `LibraryView` search**

Behavior:
- `query` empty → existing `GET /items` browse
- `query` non-empty && `kb` is biz code → retrieve with that `biz_line_id` (resolve UUID from nav/biz list: extend nav or call `/biz-lines` once — **use `GET /api/v1/biz-lines` map code→id** cached in state)
- `kb===all"` → for each biz line call retrieve (or single backend support later); merge unique by item id, cap 20; **implement sequential merge client-side**
- `kb===need"` → keep list_feed filter (no retrieve)
- `kb===design"` → panel unchanged
- On retrieve error → toast + fallback `GET /items?q=`

- [x] **Step 4: DocCard hit line**

```tsx
{item.hitSnippet ? (
  <p className="mt-1 text-[11.5px] text-muted-foreground">
    命中：{item.hitSnippet}
  </p>
) : null}
```

- [x] **Step 5: Run**

```bash
cd web && npm test -- --reporter=dot && npx tsc --noEmit
```

Expected: PASS

- [x] **Step 6: Commit**

```bash
git commit -m "feat(web): wire library search to hybrid retrieve hits"
```

- [x] **Step 7: Stop for human Pass**（Pass）

---

### Task K.R.6: Seed backfill + acceptance checklist

**Files:**
- Modify: `api/app/main.py` lifespan (after `seed_library_items`, reindex published items in stub mode)
- Modify: `api/app/seed/library_items.py` or add `api/app/seed/index_library.py`
- Modify: `docs/superpowers/specs/2026-11-11-knowledge-retrieval-upgrade-design.md` status → Accepted
- Modify: `docs/superpowers/plans/2026-11-05-pm-ai-workbench-p0-pipeline.md` (link Wave K.R)
- Create: short checklist section at end of this plan (below) marked done when verified

- [ ] **Step 1: Backfill helper**

```python
def backfill_library_index(db: Session) -> int:
    from app.agents.gateway import get_ai_gateway
    gateway = get_ai_gateway()
    n = 0
    for item in db.scalars(select(LibraryItem).where(LibraryItem.status == ItemStatus.published)):
        reindex_library_item(db, item.id, embed_fn=gateway.embed)
        n += 1
    return n
```

Call from lifespan after seeds when `AUTO_SEED_BIZ_LINES` true (catch errors so boot never dies).

- [ ] **Step 2: Manual acceptance (local)**

```bash
# API
curl -s -X POST http://127.0.0.1:8091/api/v1/library/retrieve \
  -H 'Content-Type: application/json' \
  -d '{"query":"验证码频控","biz_line_id":"<platform uuid>","modes":["hybrid"]}'
# expect chunk_content present when mode=stub after backfill

# UI: /library → pick 平台 → search 验证码 → see 命中行
```

- [ ] **Step 3: Full pytest + web test**

`cd api && python -m pytest tests/ -q`  
`cd web && npm test`

- [ ] **Step 4: Commit docs + backfill**

```bash
git commit -m "feat(api): backfill library chunk index on seed boot"
```

- [ ] **Step 5: Stop — Wave K.R complete (human Pass)**

---

## Acceptance checklist (spec §8)

| # | Check | Task |
|---|-------|------|
| 1 | Heading-tree chunks; no mid-sentence split on short text | K.R.2 |
| 2 | Cross-kb retrieve still denied | K.R.4 |
| 3 | Stub hybrid hits expected chunk; rerank order testable | K.R.3–4 |
| 4 | Reindex replaces chunks | K.R.2 |
| 5 | Embed failure → keyword + `degraded=embed` | K.R.4 |
| 6 | Library UI shows 命中 snippet | K.R.5 |
| 7 | Need projections not vectorized | K.R.4/6 |

---

## Spec coverage self-review

| Spec section | Plan task |
|--------------|-----------|
| §3 models + config | K.R.1 |
| §4 chunking + reindex triggers | K.R.2 |
| §5.4 Adapter embed/rerank | K.R.3 |
| §5 hybrid/RRF/degrade | K.R.4 |
| §6 API retrieve/reindex | K.R.2, K.R.4 |
| §7 library UI | K.R.5 |
| §8 tests | embedded per task |
| §9 K.R.1–6 | this plan |
| Need projection skip | Global + K.R.4 |
| JSON embeddings vs pgvector ANN | K.R.1 decision: JSON this wave for SQLite CI; ANN native index deferred — **documented in K.R.1**; matches “pgvector-ready” without blocking tests |

No TBD placeholders remain after the JSON-embedding decision above.
