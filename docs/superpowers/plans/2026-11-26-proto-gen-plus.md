# Proto-Gen+ Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Enhance proto `generate` to emit FrameTree (`pages[].tree`) + `layoutIntent`/`viewport` for H5 and mid-platform admin skeletons, with stronger validation, dual stub fixtures, and canvas tree rendering (old flat docs still open).

**Architecture:** Extend existing `ProtoAgent` / `proto_fixture` / `POST .../proto/generate` (Approach A). Optional body `layoutIntent` (`h5`|`admin`, default `h5`) selects viewport constants and stub/live shape. New validators enforce tree + hierarchy gates on generate only. FE normalizes optional `tree`; `PhoneStage` (or split `proto-stage`) renders tree when present, else flat fallback.

**Tech Stack:** FastAPI · Pydantic · pytest · AiGatewayAdapter · Next.js · TypeScript · Tailwind

**Spec:** [`../specs/2026-11-26-proto-gen-plus-design.md`](../specs/2026-11-26-proto-gen-plus-design.md)

## Global Constraints

- No tree_patch / Undo / DSL panel / D2C / SSE / P.5 Doc
- camelCase document keys; generate **requires** `pages[].tree`; PATCH does **not** require tree
- Viewports: `h5` → `{w:375,h:812}`；`admin` → `{w:960,h:640}`
- FrameNode whitelist: containers `stack|header|sidebar|main|section|footer`; leaves `title|subtitle|field|input|button|tip|text|spacer`
- Errors: `PROTO_INTENT` 400；`PROTO_VALIDATE` 422；`PROTO_FINAL` 403（沿用）
- Prompts only under `services/ai_engine/prompts/`
- Stub pytest-stable；live ≤2 self-correct（与现 ProtoAgent 循环一致）
- Human Pass gate（`.cursorrules` §5）：每 Task 结束后停止；**Pass 前不 commit**
- Pass 输出必含：改动文件、自动化结果、逐步冒烟、需人工补充处、建议 commit
- Frontend: no `any`；单文件 ≤500 行；Tailwind only
- NeedChat `gen_proto` 本波默认 `h5`（不强制 intent UI）

## File map

| Path | Responsibility |
|------|----------------|
| `api/app/agents/proto_fixture.py` | `build_stub_document(need_id, version, layout_intent)` — h5 + admin fixtures with tree |
| `api/app/agents/proto_validate.py` | FrameNode whitelist + generate structure gates |
| `api/app/agents/proto_agent.py` | pass `layout_intent`; validate via `proto_validate` |
| `services/ai_engine/prompts/proto_generate.yaml` | require tree + layoutIntent/viewport rules |
| `api/app/schemas/proto.py` | `ProtoGenerateIn` |
| `api/app/services/proto_service.py` | `generate_proto(..., layout_intent)`; `InvalidIntent` / `ProtoValidate` |
| `api/app/api/v1/protos.py` | accept body; map errors |
| `api/app/services/need_messages.py` | keep default h5（不传 intent） |
| `api/tests/test_proto.py` | extend；或 `test_proto_gen_plus.py` |
| `web/src/lib/proto/types.ts` | `FrameNode`, `LayoutIntent`, page.tree, layoutIntent |
| `web/src/lib/proto/api-doc.ts` | normalize tree / layoutIntent |
| `web/src/lib/needs/client.ts` | `generateProto(needId, { layoutIntent? })` |
| `web/src/components/proto-canvas/frame-tree-stage.tsx` | tree renderer（新文件，控行数） |
| `web/src/components/proto-canvas/phone-stage.tsx` | 有 tree 委托；无 tree 扁平；按 viewport 定框 |

### Locked constants

| Name | Value |
|------|--------|
| Default intent | `h5` |
| H5 viewport | `{ "w": 375, "h": 812 }` |
| Admin viewport | `{ "w": 960, "h": 640 }` |
| Generate body | `{ "layoutIntent": "h5" \| "admin" }` optional |
| `PROTO_INTENT` | HTTP 400 |
| `PROTO_VALIDATE` | HTTP 422 |
| Admin hierarchy | tree contains types `header`, `sidebar`, `main` |
| H5 hierarchy | ≥2 `section` **or** (≥1 `section` and ≥1 `footer`) |

---

### Task Gen+.1: BE fixtures + validator + agent + API + pytest

**Files:**
- Modify: `api/app/agents/proto_fixture.py`
- Create: `api/app/agents/proto_validate.py`
- Modify: `api/app/agents/proto_agent.py`
- Modify: `services/ai_engine/prompts/proto_generate.yaml`
- Modify: `api/app/schemas/proto.py`
- Modify: `api/app/services/proto_service.py`
- Modify: `api/app/api/v1/protos.py`
- Create: `api/tests/test_proto_gen_plus.py`
- Modify: `api/tests/test_proto.py`（默认 generate 断言仍过：现 stub 升级为带 tree 的 h5）

**Interfaces:**
- `VALID_INTENTS = frozenset({"h5", "admin"})`
- `VIEWPORTS = {"h5": {"w": 375, "h": 812}, "admin": {"w": 960, "h": 640}}`
- `def build_stub_document(need_id: str, version: int, layout_intent: str = "h5") -> dict`
- `def validate_generated_document(doc: Mapping[str, Any], *, need_id: str, layout_intent: str) -> dict`
- `class InvalidIntent(Exception)` / `class ProtoValidate(Exception)` in `proto_service`
- `class ProtoGenerateIn(BaseModel): layoutIntent: Optional[str] = None`
- `def generate_proto(db, need_id, *, layout_intent: str | None = None, agent=None)`
- `ProtoAgent.generate(..., layout_intent: str = "h5")`

- [ ] **Step 1: Write failing tests**

Create `api/tests/test_proto_gen_plus.py`:

```python
from __future__ import annotations

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.agents import gateway as gateway_mod
from app.config import get_settings


@pytest.fixture(autouse=True)
def _force_stub_gateway(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("PM_AI_GATEWAY_MODE", "stub")
    get_settings.cache_clear()
    gateway_mod.get_ai_gateway.cache_clear()
    yield
    get_settings.cache_clear()
    gateway_mod.get_ai_gateway.cache_clear()


def _attach(client: TestClient, title: str = "Gen+") -> str:
    thread_id = client.post("/api/v1/threads", json={"title": title}).json()["id"]
    client.patch(f"/api/v1/threads/{thread_id}", json={"picked": ["点A"]})
    return client.post(
        f"/api/v1/threads/{thread_id}/attach-need",
        json={"title": title, "biz_code": "main_app"},
    ).json()["need_id"]


def _collect_types(node: dict) -> set[str]:
    found = {node["type"]}
    for child in node.get("children") or []:
        found |= _collect_types(child)
    return found


def test_generate_default_h5_has_tree(client: TestClient) -> None:
    need_id = _attach(client)
    res = client.post(f"/api/v1/needs/{need_id}/proto/generate")
    assert res.status_code == 200
    doc = res.json()["proto"]["document"]
    assert doc["layoutIntent"] == "h5"
    assert doc["viewport"] == {"w": 375, "h": 812}
    page = doc["pages"][0]
    assert "tree" in page
    types = _collect_types(page["tree"])
    assert "section" in types
    assert len([t for t in types if t == "section"]) >= 1
    # hierarchy: ≥2 section OR section+footer
    sections = _count_type(page["tree"], "section")
    footers = _count_type(page["tree"], "footer")
    assert sections >= 2 or (sections >= 1 and footers >= 1)


def _count_type(node: dict, type_name: str) -> int:
    n = 1 if node.get("type") == type_name else 0
    for child in node.get("children") or []:
        n += _count_type(child, type_name)
    return n


def test_generate_admin_skeleton(client: TestClient) -> None:
    need_id = _attach(client, "中台")
    res = client.post(
        f"/api/v1/needs/{need_id}/proto/generate",
        json={"layoutIntent": "admin"},
    )
    assert res.status_code == 200
    doc = res.json()["proto"]["document"]
    assert doc["layoutIntent"] == "admin"
    assert doc["viewport"] == {"w": 960, "h": 640}
    types = _collect_types(doc["pages"][0]["tree"])
    assert {"header", "sidebar", "main"} <= types


def test_generate_invalid_intent(client: TestClient) -> None:
    need_id = _attach(client)
    res = client.post(
        f"/api/v1/needs/{need_id}/proto/generate",
        json={"layoutIntent": "tablet"},
    )
    assert res.status_code == 400
    assert res.json()["detail"] == "PROTO_INTENT"


def test_flat_document_get_still_ok(client: TestClient, db_session: Session) -> None:
    """Simulate legacy flat explore doc without tree."""
    from app.models.need import Need
    from app.models.proto import Proto, ProtoStatus

    need_id = _attach(client, "旧稿")
    client.post(f"/api/v1/needs/{need_id}/proto/generate")
    row = db_session.query(Proto).filter(Proto.need_id == need_id).one()
    flat = {
        "needId": need_id,
        "version": row.version,
        "status": "explore",
        "fidelity": "L2",
        "viewport": {"w": 375, "h": 812},
        "pages": [{"id": "page-0", "name": "旧页", "order": 0}],
        "elements": [
            {
                "id": "el-1",
                "pageId": "page-0",
                "name": "标题",
                "role": "title",
                "docClauseId": None,
                "props": {"text": "旧"},
            }
        ],
        "changes": [],
    }
    row.document = flat
    db_session.commit()
    got = client.get(f"/api/v1/needs/{need_id}/proto")
    assert got.status_code == 200
    assert "tree" not in got.json()["document"]["pages"][0]
```

Also update `test_proto.py::test_generate_stub_and_get` expectations if needed so default stub still returns 200 with pages/elements（tree 额外存在即可，不必改断言除非失败）.

- [ ] **Step 2: Run tests — expect FAIL**

```bash
cd api && python -m pytest tests/test_proto_gen_plus.py -v
```

Expected: FAIL（`layoutIntent` / tree 尚未实现，或 422 对未知 body 字段——实现后 body 被接受）.

- [ ] **Step 3: Implement fixtures**

Replace `api/app/agents/proto_fixture.py` with intent-aware builders. Minimal shapes:

**H5** — one page, root `stack` → `section`(hero) + `section`(form) + optional `footer`; leaves bind `el-*`.

**Admin** — one page, root `stack` → `header` + horizontal `stack` of `sidebar` + `main`（main 内 `section`）；viewport 960×640；`layoutIntent: "admin"`.

`build_stub_document(need_id, version, layout_intent="h5")` must set `layoutIntent` + matching viewport + non-empty `tree` on every page + elements with matching `pageId` + binds.

- [ ] **Step 4: Implement `proto_validate.py`**

```python
CONTAINER_TYPES = frozenset({"stack", "header", "sidebar", "main", "section", "footer"})
LEAF_TYPES = frozenset(
    {"title", "subtitle", "field", "input", "button", "tip", "text", "spacer"}
)
ALL_TYPES = CONTAINER_TYPES | LEAF_TYPES

def validate_generated_document(doc, *, need_id: str, layout_intent: str) -> dict:
    # require keys incl. pages/elements/layoutIntent/viewport
    # each page.tree present; walk tree: type in ALL_TYPES; bindElementId ∈ page elements
    # hierarchy gates per layout_intent
    # return sanitized dict (drop unknown node keys)
```

Raise `ValueError` with clear message；agent/service 映射为 `ProtoValidate`.

- [ ] **Step 5: Wire agent + service + router + prompt**

- `ProtoAgent.generate(..., layout_intent="h5")`：stub 调 `build_stub_document(..., layout_intent)`；live user context 含 `layoutIntent`；成功路径走 `validate_generated_document`.
- `generate_proto`：normalize intent（None→`h5`）；非法 → `InvalidIntent`；捕获 validate → `ProtoValidate`.
- Router：`body: ProtoGenerateIn | None = None`；`except InvalidIntent → 400 PROTO_INTENT`；`except ProtoValidate → 422 PROTO_VALIDATE`.
- Prompt：要求输出 `layoutIntent`、`viewport`、每页 `tree`、白名单 type、admin/h5 层级规则；viewport 常量写死在 prompt。

- [ ] **Step 6: Run pytest**

```bash
cd api && python -m pytest tests/test_proto_gen_plus.py tests/test_proto.py tests/test_proto_nl_patch.py -v
```

Expected: PASS（NL patch / finalize 回归不过则修兼容）.

- [ ] **Step 7: Stop for human Pass**

冒烟：
1. `POST .../generate` 无 body → h5 tree + 375×812  
2. `POST .../generate` `{"layoutIntent":"admin"}` → 三区 + 960×640  
3. `{"layoutIntent":"x"}` → 400 `PROTO_INTENT`  
4. 旧扁平 GET 200  

输出改动文件 / 测试结果 / 建议 commit：`feat(proto): Gen+ fixtures validate layoutIntent generate`

**Do not commit until Pass.**

---

### Task Gen+.2: FE types + normalize + generateProto client

**Files:**
- Modify: `web/src/lib/proto/types.ts`
- Modify: `web/src/lib/proto/api-doc.ts`
- Modify: `web/src/lib/proto/index.ts`（若需导出）
- Modify: `web/src/lib/needs/client.ts`
- Modify: `web/src/lib/needs/types.ts`（若 generate body 类型需要）
- Test: 若有 `api-doc` / proto 单测则补；否则用 `npx tsc --noEmit`（按仓库惯例）

- [ ] **Step 1: Extend types**

```typescript
export type LayoutIntent = "h5" | "admin"

export type FrameNodeType =
  | "stack"
  | "header"
  | "sidebar"
  | "main"
  | "section"
  | "footer"
  | "title"
  | "subtitle"
  | "field"
  | "input"
  | "button"
  | "tip"
  | "text"
  | "spacer"

export type FrameNode = {
  id: string
  type: FrameNodeType
  children?: FrameNode[]
  bindElementId?: string
}

export type ProtoPage = {
  id: string
  name: string
  order: number
  tree?: FrameNode
}

export type ProtoDocument = {
  needId: string
  version: number
  status: ProtoStatus
  fidelity: ProtoFidelity
  layoutIntent?: LayoutIntent
  viewport: { w: number; h: number }
  pages: ProtoPage[]
  elements: ProtoElement[]
  changes: ProtoChange[]
}
```

- [ ] **Step 2: Normalize tree in `api-doc.ts`**

Add `normalizeFrameNode(value: unknown): FrameNode | undefined`：白名单 type；递归 children；可选 `bindElementId`。  
Pages map 时附带 `tree: normalizeFrameNode(page.tree)`（缺省则 undefined）。  
Root：`layoutIntent` 仅当 `h5`|`admin` 时写入。

- [ ] **Step 3: Client**

```typescript
export const generateProto = (
  needId: string,
  opts?: { layoutIntent?: "h5" | "admin" }
) =>
  apiFetch<ProtoGenerateOut>(
    `/api/v1/needs/${encodeURIComponent(needId)}/proto/generate`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        opts?.layoutIntent ? { layoutIntent: opts.layoutIntent } : {}
      ),
    }
  )
```

空 `{}` 与无 body 均合法（后端默认 h5）。

- [ ] **Step 4: Typecheck**

```bash
cd web && npx tsc --noEmit
```

Expected: PASS

- [ ] **Step 5: Stop for human Pass**

冒烟：浏览器或临时调用 `generateProto(id, { layoutIntent: "admin" })` 后 `normalizeApiProtoDocument` 含 tree。  
建议 commit：`feat(web): Gen+ proto types tree normalize generateProto intent`

**Do not commit until Pass.**

---

### Task Gen+.3: Canvas tree stage + viewport chrome

**Files:**
- Create: `web/src/components/proto-canvas/frame-tree-stage.tsx`
- Modify: `web/src/components/proto-canvas/phone-stage.tsx`
- Keep `ElementView` 可抽到共享或从 phone-stage import（避免 >500 行；若膨胀则拆 `element-view.tsx`）

- [ ] **Step 1: `frame-tree-stage.tsx`**

递归渲染 `FrameNode`：
- `header`：顶栏条  
- `sidebar` + `main`：横向 flex（sidebar 固定宽 ~180px）  
- `section` / `stack` / `footer`：纵向块，带浅底区分区块  
- 叶子：用 `bindElementId` 查 `doc.elements`，复用与 PhoneStage 相同的视觉（抽 `ElementView` 或内联同等 Tailwind）  
- 无 bind 的叶子：灰色占位文案 `type`

点击叶子 → `onSelect(bindElementId)`。

- [ ] **Step 2: Update `PhoneStage`**

```typescript
const page = doc.pages[pageIndex]
const hasTree = page?.tree != null
const vw = doc.viewport.w
const vh = doc.viewport.h
const isAdmin = doc.layoutIntent === "admin" || vw >= 800

// outer stage width: style={{ width: vw }} (cap with max-w-full + overflow auto on parent if needed)
// admin: no status-bar chrome; h5: keep 9:41 bar
// body: hasTree ? <FrameTreeStage ... /> : <PageElements ... />
```

父级画布已有滚动时，舞台按 `viewport.w` 定宽即可（960 可横向滚动，符合「缩小但仍宽于手机」）.

- [ ] **Step 3: Manual smoke**

1. API Need generate 默认 → 手机框 + 多 section 分层  
2. 调 generate admin（可用临时按钮或 curl 后刷新画布）→ 960 框 + header/sidebar/main 可辨  
3. 旧扁平稿 → 仍列表渲染  
4. NL「把按钮改成绿色」仍可用；finalize 仍可用  

- [ ] **Step 4: Stop for human Pass**

建议 commit：`feat(web): Gen+ canvas FrameTree stage by viewport`

**Do not commit until Pass.**

---

### Task Gen+.4: Docs closeout

**Files:**
- Modify: `docs/superpowers/specs/2026-11-26-proto-gen-plus-design.md`（状态已 Accepted 则只补实现计划链接）
- Modify: `docs/superpowers/plans/2026-11-26-proto-gen-plus.md`（勾选完成 Task）
- Optional: pipeline 轻量指针到 Gen+（若改动面小）

- [ ] **Step 1: Link plan from spec**

在 Gen+ design 头信息加：

```markdown
- **实现计划**：[`../plans/2026-11-26-proto-gen-plus.md`](../plans/2026-11-26-proto-gen-plus.md)
```

- [ ] **Step 2: Mark plan tasks complete after prior Passes**

- [ ] **Step 3: Stop for human Pass**

建议 commit：`docs(proto): link Gen+ plan and closeout`

**Do not commit until Pass.**

---

## Spec coverage self-review

| Spec 项 | Task |
|---------|------|
| layoutIntent + viewports 375/960 | Gen+.1 |
| pages[].tree + whitelist | Gen+.1 / Gen+.2 |
| admin 三区 / h5 多 section 门禁 | Gen+.1 |
| stub 双 fixture | Gen+.1 |
| PROTO_INTENT / PROTO_VALIDATE | Gen+.1 |
| 旧稿无 tree 兼容 | Gen+.1 + Gen+.3 |
| 画布分层 + admin 框 | Gen+.3 |
| finalize + NL props 保持 | Gen+.1 回归 + Gen+.3 冒烟 |
| NeedChat 默认 h5 | Gen+.1（不改即可） |
| 非目标未入库 | 全局约束 |

## Placeholder scan

无 TBD/TODO；常量与错误码已锁。
