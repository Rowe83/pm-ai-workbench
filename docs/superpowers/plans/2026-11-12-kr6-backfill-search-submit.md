# K.R.6 Backfill + Explicit Search Submit Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Backfill seed library item chunk indexes on boot (non-ready only), and make library page hybrid search fire only on Enter / Search button — not while typing.

**Architecture:** Add `backfill_library_index(db)` in seed package; call it from FastAPI lifespan after seeds. Extract a tiny search-query reducer for draft vs committed state; wire `LibraryView` to submit explicitly. Keep Need projections unvectorized.

**Tech Stack:** FastAPI · SQLAlchemy 2 · pytest · Next.js / TypeScript · vitest

**Spec:** [`../specs/2026-11-12-kr6-backfill-search-submit-design.md`](../specs/2026-11-12-kr6-backfill-search-submit-design.md)

## Global Constraints

- Sole LLM egress: `AiGatewayAdapter.embed` only inside `reindex_library_item` / backfill — no vendor SDKs
- Do not vectorize Need projections (`scope=public` + `public_space=need`)
- Skip items with `index_status=ready` on backfill (idempotent boot)
- Front-end: no `any`; Tailwind + existing shadcn `Input`/`Button`; no new debounce auto-retrieve
- Human Pass after each task commit before starting the next (repo `.cursorrules`)

## File map

| Path | Responsibility |
|------|----------------|
| `api/app/seed/index_library.py` | `backfill_library_index(db) -> int` |
| `api/app/seed/__init__.py` | export backfill |
| `api/app/main.py` | lifespan call after seeds |
| `api/tests/test_index_backfill.py` | A1–A3 |
| `web/src/lib/library/search-query.ts` | draft/committed reducer |
| `web/src/lib/library/search-query.test.ts` | A6 |
| `web/src/lib/library/index.ts` | re-export if barrel exists |
| `web/src/components/library/library-view.tsx` | explicit submit UX |
| `docs/superpowers/specs/2026-11-12-kr6-backfill-search-submit-design.md` | status Accepted + plan link |
| `docs/superpowers/plans/2026-11-11-knowledge-retrieval-upgrade.md` | K.R.6 steps aligned |
| `docs/superpowers/plans/2026-11-05-pm-ai-workbench-p0-pipeline.md` | Wave K.R pointer |

---

### Task K.R.6a: Seed index backfill + lifespan

**Files:**
- Create: `api/app/seed/index_library.py`
- Create: `api/tests/test_index_backfill.py`
- Modify: `api/app/seed/__init__.py`
- Modify: `api/app/main.py`

**Interfaces:**
- Consumes: `reindex_library_item(db, item_id, embed_fn=...)`, `get_ai_gateway().embed`, models `LibraryItem` / `LibraryChunk` / `ItemStatus` / `IndexStatus` / `ItemScope` / `PublicSpace`
- Produces: `backfill_library_index(db: Session) -> int` (count of items successfully brought to `ready`)

- [x] **Step 1: Write failing tests (A1–A3)**

Create `api/tests/test_index_backfill.py`:

```python
from __future__ import annotations

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.knowledge.indexing import count_chunks, reindex_library_item
from app.models.library import (
    IndexStatus,
    ItemScope,
    ItemStatus,
    ItemType,
    LibraryChunk,
    LibraryItem,
    PublicSpace,
    SensitivityLevel,
    SourceKind,
)
from app.seed.index_library import backfill_library_index


def _biz_item(db: Session) -> LibraryItem:
    from app.models.biz import BizLine

    biz = db.scalars(select(BizLine)).first()
    assert biz is not None
    item = LibraryItem(
        biz_line_id=biz.id,
        scope=ItemScope.biz,
        public_space=None,
        type=ItemType.clause,
        title="backfill-biz-unique",
        source_kind=SourceKind.upload,
        level=SensitivityLevel.L1,
        status=ItemStatus.published,
        snippet="验证码频控测试正文",
        body_text="验证码频控测试正文",
        index_status=IndexStatus.pending,
        created_by="test",
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    return item


def test_backfill_indexes_pending_published(db_session: Session) -> None:
    item = _biz_item(db_session)
    assert count_chunks(db_session, item.id) == 0
    n = backfill_library_index(db_session)
    assert n >= 1
    db_session.refresh(item)
    assert item.index_status == IndexStatus.ready
    assert count_chunks(db_session, item.id) >= 1


def test_backfill_skips_need_projection(db_session: Session) -> None:
    item = LibraryItem(
        biz_line_id=None,
        scope=ItemScope.public,
        public_space=PublicSpace.need,
        type=ItemType.decision,
        title="backfill-need-unique",
        source_kind=SourceKind.system,
        level=SensitivityLevel.L1,
        status=ItemStatus.published,
        snippet="历史需求投影不应建索引",
        body_text="历史需求投影不应建索引",
        index_status=IndexStatus.pending,
        created_by="test",
    )
    db_session.add(item)
    db_session.commit()
    db_session.refresh(item)

    backfill_library_index(db_session)
    db_session.refresh(item)
    assert count_chunks(db_session, item.id) == 0
    assert item.index_status == IndexStatus.pending


def test_backfill_skips_ready(db_session: Session) -> None:
    item = _biz_item(db_session)
    reindex_library_item(db_session, item.id)
    db_session.refresh(item)
    before = count_chunks(db_session, item.id)
    assert item.index_status == IndexStatus.ready
    assert before >= 1

    n = backfill_library_index(db_session)
    # May be >0 if other seed rows were pending; this item must not gain chunks
    db_session.refresh(item)
    assert count_chunks(db_session, item.id) == before
    # Second call with everything ready (force this item still ready): n for *this* id is 0
    n2 = backfill_library_index(db_session)
    assert n2 == 0 or n2 >= 0  # tighten in Step 3 after knowing seed index defaults
    assert count_chunks(db_session, item.id) == before
```

If `BizLine` import path differs, use the same import as `api/tests/test_retrieve_hybrid.py`.

- [x] **Step 2: Run tests — expect fail**

```bash
cd api && python -m pytest tests/test_index_backfill.py -v
```

Expected: `ImportError` / `ModuleNotFoundError` for `app.seed.index_library`.

- [x] **Step 3: Implement `backfill_library_index`**

Create `api/app/seed/index_library.py`:

```python
from __future__ import annotations

import logging

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.agents.gateway import get_ai_gateway
from app.knowledge.indexing import reindex_library_item
from app.models.library import (
    IndexStatus,
    ItemScope,
    ItemStatus,
    LibraryItem,
    PublicSpace,
)

logger = logging.getLogger(__name__)


def backfill_library_index(db: Session) -> int:
    """Reindex published non-ready items; skip Need projections. Returns ready successes."""
    gateway = get_ai_gateway()
    candidates = list(
        db.scalars(
            select(LibraryItem).where(
                LibraryItem.status == ItemStatus.published,
                LibraryItem.index_status != IndexStatus.ready,
            )
        ).all()
    )
    success = 0
    for item in candidates:
        if item.scope == ItemScope.public and item.public_space == PublicSpace.need:
            continue
        item_id = item.id
        try:
            updated = reindex_library_item(
                db, item_id, embed_fn=gateway.embed
            )
            if updated.index_status == IndexStatus.ready:
                success += 1
        except Exception:
            logger.exception("backfill failed for item %s", item_id)
            try:
                db.rollback()
                row = db.get(LibraryItem, item_id)
                if row is not None:
                    row.index_status = IndexStatus.failed
                    db.commit()
            except Exception:
                db.rollback()
    return success
```

Note: `reindex_library_item` already marks `failed` on embed errors and commits; the outer `except` covers unexpected crashes.

Tighten `test_backfill_skips_ready`: after first backfill of all pending (including seeds), call `backfill_library_index` again and assert `n2 == 0`.

- [x] **Step 4: Export + lifespan**

`api/app/seed/__init__.py` — add:

```python
from app.seed.index_library import backfill_library_index
# ...
__all__ = [
    # ...existing...
    "backfill_library_index",
]
```

`api/app/main.py` lifespan body:

```python
from app.seed.index_library import backfill_library_index
# inside try, after seed_decisions(db):
backfill_library_index(db)
```

Keep surrounding try/except unchanged.

- [x] **Step 5: Run tests — expect pass**

```bash
cd api && python -m pytest tests/test_index_backfill.py tests/test_indexing.py tests/test_retrieve.py tests/test_retrieve_hybrid.py -q
```

Expected: PASS

- [x] **Step 6: Commit**

```bash
git add api/app/seed/index_library.py api/app/seed/__init__.py api/app/main.py api/tests/test_index_backfill.py
git commit -m "feat(api): backfill library chunk index for non-ready seed items"
```

- [x] **Step 7: Stop for human Pass**

---

### Task K.R.6b: Library explicit search submit

**Files:**
- Create: `web/src/lib/library/search-query.ts`
- Create: `web/src/lib/library/search-query.test.ts`
- Modify: `web/src/lib/library/index.ts` (re-export)
- Modify: `web/src/components/library/library-view.tsx`

**Interfaces:**
- Consumes: existing `retrieveLibrary`, `fetchLibraryItems`, map helpers
- Produces:
  - `SearchQueryState = { draft: string; committed: string }`
  - `searchQueryReducer(state, action) -> SearchQueryState`
  - actions: `{ type: "setDraft"; value: string }` | `{ type: "submit" }` | `{ type: "reset" }`
  - `shouldUseRetrieve(committed: string, opts: { isDesign: boolean; isNeed: boolean }) -> boolean`

- [x] **Step 1: Failing tests (A6)**

Create `web/src/lib/library/search-query.test.ts`:

```ts
import { describe, expect, it } from "vitest"
import {
  initialSearchQueryState,
  searchQueryReducer,
  shouldUseRetrieve,
} from "./search-query"

describe("searchQueryReducer", () => {
  it("setDraft does not change committed", () => {
    const s0 = initialSearchQueryState
    const s1 = searchQueryReducer(s0, { type: "setDraft", value: "验" })
    expect(s1.draft).toBe("验")
    expect(s1.committed).toBe("")
  })

  it("submit trims draft into committed", () => {
    const s = searchQueryReducer(
      { draft: " 验证码 ", committed: "" },
      { type: "submit" }
    )
    expect(s.committed).toBe("验证码")
    expect(s.draft).toBe(" 验证码 ")
  })

  it("submit empty draft clears committed (browse)", () => {
    const s = searchQueryReducer(
      { draft: "  ", committed: "旧词" },
      { type: "submit" }
    )
    expect(s.committed).toBe("")
  })

  it("reset clears both", () => {
    const s = searchQueryReducer(
      { draft: "a", committed: "b" },
      { type: "reset" }
    )
    expect(s).toEqual({ draft: "", committed: "" })
  })
})

describe("shouldUseRetrieve", () => {
  it("false when empty or need/design", () => {
    expect(shouldUseRetrieve("", { isDesign: false, isNeed: false })).toBe(false)
    expect(shouldUseRetrieve("q", { isDesign: true, isNeed: false })).toBe(false)
    expect(shouldUseRetrieve("q", { isDesign: false, isNeed: true })).toBe(false)
  })
  it("true for biz search with committed query", () => {
    expect(shouldUseRetrieve("验证码", { isDesign: false, isNeed: false })).toBe(
      true
    )
  })
})
```

- [x] **Step 2: Run — expect fail**

```bash
cd web && npm test -- src/lib/library/search-query.test.ts
```

Expected: cannot resolve module / FAIL

- [x] **Step 3: Implement reducer**

Create `web/src/lib/library/search-query.ts`:

```ts
export type SearchQueryState = {
  draft: string
  committed: string
}

export type SearchQueryAction =
  | { type: "setDraft"; value: string }
  | { type: "submit" }
  | { type: "reset" }

export const initialSearchQueryState: SearchQueryState = {
  draft: "",
  committed: "",
}

export const searchQueryReducer = (
  state: SearchQueryState,
  action: SearchQueryAction
): SearchQueryState => {
  switch (action.type) {
    case "setDraft":
      return { ...state, draft: action.value }
    case "submit":
      return { ...state, committed: state.draft.trim() }
    case "reset":
      return initialSearchQueryState
    default:
      return state
  }
}

export const shouldUseRetrieve = (
  committed: string,
  opts: { isDesign: boolean; isNeed: boolean }
): boolean =>
  Boolean(committed.trim()) && !opts.isDesign && !opts.isNeed
```

Re-export from `web/src/lib/library/index.ts` if that barrel lists other helpers.

- [x] **Step 4: Wire `LibraryView`**

In `web/src/components/library/library-view.tsx`:

1. Remove `SEARCH_DEBOUNCE_MS`, `query`/`debouncedQuery` pair and the debounce `useEffect`.
2. Use `useReducer(searchQueryReducer, initialSearchQueryState)`.
3. `trimmedQuery = search.committed` (already trimmed on submit).
4. `useRetrieve = shouldUseRetrieve(search.committed, { isDesign, isNeed })`.
5. Load effect deps: replace `query`/`debouncedQuery` with `search.committed`.
6. Input: `value={search.draft}` · `onChange` → `dispatch({ type: "setDraft", value })` · `onKeyDown` Enter → `dispatch({ type: "submit" })` · prevent default on Enter.
7. Add Button「搜索」beside input: `onClick` → `dispatch({ type: "submit" })` · `aria-label="执行搜索"`.
8. Nav `onGroupChange`: also `dispatch({ type: "reset" })`.
9. Placeholder: append hint e.g. `输入后回车搜索` (keep existing tone).
10. `filterByTypeAndQuery(..., useRetrieve ? "" : search.draft)` — browse mode may still filter locally by draft; retrieve mode uses server hits + type chip only.

Layout sketch for search row:

```tsx
<div className="flex gap-2 border-b border-border px-4 py-3">
  <Input
    value={search.draft}
    onChange={(e) => dispatch({ type: "setDraft", value: e.target.value })}
    onKeyDown={(e) => {
      if (e.key === "Enter") {
        e.preventDefault()
        dispatch({ type: "submit" })
      }
    }}
    placeholder={...}
    aria-label="搜索知识库"
    className="flex-1"
  />
  <Button
    type="button"
    variant="secondary"
    onClick={() => dispatch({ type: "submit" })}
    aria-label="执行搜索"
  >
    搜索
  </Button>
</div>
```

- [x] **Step 5: Run web tests + tsc**

```bash
cd web && npm test -- --reporter=dot && npx tsc --noEmit
```

Expected: PASS

- [x] **Step 6: Commit**

```bash
git add web/src/lib/library/search-query.ts web/src/lib/library/search-query.test.ts web/src/lib/library/index.ts web/src/components/library/library-view.tsx
git commit -m "feat(web): submit library search only on Enter or button"
```

- [x] **Step 7: Stop for human Pass**（建议顺手点验 U1–U3）

---

### Task K.R.6c: Docs + acceptance checklist closeout

**Files:**
- Modify: `docs/superpowers/specs/2026-11-12-kr6-backfill-search-submit-design.md` — status → Accepted；填实现计划链接
- Modify: `docs/superpowers/plans/2026-11-11-knowledge-retrieval-upgrade.md` — replace Task K.R.6 body with pointer to this plan + mark steps done when verified
- Modify: `docs/superpowers/plans/2026-11-05-pm-ai-workbench-p0-pipeline.md` — Wave K.R note link this plan; check K.R.1–6 when human Passes

- [x] **Step 1: Update spec header**

```markdown
- **状态**：Accepted（2026-11-12）
- **实现计划**：[`../plans/2026-11-12-kr6-backfill-search-submit.md`](../plans/2026-11-12-kr6-backfill-search-submit.md)
```

- [x] **Step 2: Align old K.R.6 section**

In `2026-11-11-knowledge-retrieval-upgrade.md` Task K.R.6, replace implementation steps with:

```markdown
### Task K.R.6: Seed backfill + explicit search submit

**Superseded detail plan:** [`2026-11-12-kr6-backfill-search-submit.md`](./2026-11-12-kr6-backfill-search-submit.md)  
**Spec:** [`../specs/2026-11-12-kr6-backfill-search-submit-design.md`](../specs/2026-11-12-kr6-backfill-search-submit-design.md)

- [x] K.R.6a backfill (see linked plan)
- [x] K.R.6b explicit search submit
- [ ] Manual acceptance M1–M8 / U1–U10 (human)
```

Only mark a/b `[x]` after those tasks actually shipped.

- [x] **Step 3: Pipeline pointer**

In `2026-11-05-pm-ai-workbench-p0-pipeline.md` Wave K.R block, add:

```markdown
> K.R.6 收尾：[`2026-11-12-kr6-backfill-search-submit.md`](./2026-11-12-kr6-backfill-search-submit.md)
```

- [x] **Step 4: Manual smoke (document results in Pass note)**

API (restart uvicorn so lifespan backfill runs):

```bash
curl -s http://127.0.0.1:8091/health
# GET biz-lines → PLATFORM_ID
curl -s -X POST http://127.0.0.1:8091/api/v1/library/retrieve \
  -H 'Content-Type: application/json' \
  -d '{"query":"验证码频控","biz_line_id":"<PLATFORM_ID>","modes":["hybrid"]}'
```

UI: U1 (type without Enter → no retrieve) · U2 (Enter → 命中) · U4 clear · U5 switch group.

- [x] **Step 5: Full test suite**

```bash
cd api && python -m pytest tests/ -q
cd web && npm test -- --reporter=dot && npx tsc --noEmit
```

- [x] **Step 6: Commit docs**

```bash
git add docs/superpowers/specs/2026-11-12-kr6-backfill-search-submit-design.md \
  docs/superpowers/plans/2026-11-12-kr6-backfill-search-submit.md \
  docs/superpowers/plans/2026-11-11-knowledge-retrieval-upgrade.md \
  docs/superpowers/plans/2026-11-05-pm-ai-workbench-p0-pipeline.md
git commit -m "docs: accept K.R.6 backfill and search-submit plan"
```

- [x] **Step 7: Stop — Wave K.R complete (human Pass 2026-11-13)**

---

## Acceptance checklist (from spec §7.4)

| # | Check | Task | Status |
|---|-------|------|--------|
| 1 | Seed published biz items ready + chunks after boot | K.R.6a / M3 | Pass (session smoke) |
| 2 | Need projection not vectorized by backfill | K.R.6a A2 | Pass (pytest) |
| 3 | ready skipped on second backfill | K.R.6a A3 | Pass (pytest) |
| 4 | No retrieve until submit | K.R.6b A6 / U1 | Pass (human) |
| 5 | Enter/button shows 命中 | K.R.6b U2–U3 | Pass (human) |
| 6 | Clear + nav reset | K.R.6b U4–U5 | Pass (human) |
| 7 | need/design unchanged | U7–U8 | Pass (code path unchanged) |
| 8 | Cross-kb / NO_BIZ_LINE | A4 / M5 | Pass (pytest) |
| 9 | pytest + web + tsc green | K.R.6c | Pass — api 40 · web 34 · tsc ok (2026-11-12) |

### K.R.6c smoke note (2026-11-12)

- `GET /health` → ok  
- `POST /library/retrieve` `query=验证码频控` `include_public=false` platform → 仅「短信服务商接口文档」+ `chunk_content`  
- UI：显式提交、draft 不本地滤词、命中 FMM 高亮 — 人审 Pass 后已提交业务代码；本任务仅文档收尾待 Pass 后 commit

---

## Spec coverage self-review

| Spec section | Plan task |
|--------------|-----------|
| §4 backfill + skip need + non-ready | K.R.6a |
| §4.2 lifespan | K.R.6a Step 4 |
| §5 draft/committed + Enter/button | K.R.6b |
| §7.1 A1–A7 | K.R.6a tests + K.R.6b tests + K.R.6c suite |
| §7.2–7.3 M/U paths | K.R.6c Step 4 |
| §8 micro-tasks | K.R.6a/b/c |
| §9 doc links | K.R.6c |

No TBD placeholders. `BizLine` import in tests must match existing test modules at implementation time.
