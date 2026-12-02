# Proto-Doc+Gaps Implementation Plan

- **状态**：已完成（W3.1–W3.9 全部 Pass）

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 定稿前 preflight（error 硬拦、warning 可过）+ final 后 DocAgent 生成文档草稿与 gaps（NeedChat `gen_doc` 非流式 + SSE 流式），置 `doc_ready`，画布与 make 文档 tab 可见。

**Architecture:** BE 纯函数 `proto_preflight` 产出 issues，`finalize_proto` 与 `GET .../proto/preflight` 共用；DocAgent 经 `AiGatewayAdapter`：正文 `chat_stream`（markdown 增量）+ gaps `chat`（JSON，解析失败自愈 1 次后降级）；草稿以 `NeedMessage(role=doc)` 落库（无迁移）；FE 只展示 API 结果。

**Tech Stack:** FastAPI · SQLAlchemy · Pydantic · pytest · AiGatewayAdapter · Next.js · TypeScript · Vitest · Tailwind

**Spec:** [`../specs/2026-12-02-proto-doc-gaps-design.md`](../specs/2026-12-02-proto-doc-gaps-design.md)

## Global Constraints

- preflight 规则：`BIND_INVALID` / `NAV_TARGET_MISSING` error；`TREE_MISSING` warning；orphan **> 0 → `ORPHAN_LOW` warning only**（2026-12-02 修订：暂停 `ORPHAN_THRESHOLD` error，待 Trace-light）
- `ok = errors.length === 0`；warning 不挡定稿
- 错误 code：`PROTO_PREFLIGHT_FAILED` → **HTTP 400**；`PROTO_NOT_FINAL` → **HTTP 400**（gen_doc 非 final）；`PROTO_NOT_FOUND` / `NEED_NOT_FOUND` 沿用
- Gap code 枚举（锁定）：`MISSING_ACCEPTANCE` · `UNCLEAR_SCOPE` · `NO_DECISION_LINK` · `GENERATION_FAILED`
- 草稿存储：`NeedMessage(role=doc, content=<markdown>, meta={"command":"gen_doc","gaps":[...],"version":<int>})`；最新一条 doc 消息即当前草稿；重复生成覆盖语义 = 新增一条并以最新为准
- `Need.doc_ready = True` 仅在草稿成功落库后置位
- Prompts 只放 `services/ai_engine/prompts/`；AI 调用只经 `AiGatewayAdapter`；禁止硬编码 Key/端点
- camelCase 请求/响应体；Pydantic 定义 Schema
- SSE：沿用 `threads.py` 的 `_sse(event, data)` 形状：`token {delta}` · `gaps {gaps}` · `done {messageId}` · `error {code,message}`
- 前端：no `any`；≤500 行/文件；Tailwind only
- Human Pass gate：每 Task 结束停止；**Pass 前不 commit**；Pass 输出：改动文件、自动化结果、冒烟、建议 commit

## File map

| Path | Responsibility |
|------|----------------|
| `api/app/services/proto_preflight.py` | 纯函数 `run_preflight(document) -> PreflightResult` |
| `api/app/schemas/proto_preflight.py` | `PreflightIssue` / `PreflightOut` Pydantic |
| `api/app/services/proto_service.py` | `finalize_proto` 先跑 preflight；`ProtoPreflightFailed` 异常 |
| `api/app/api/v1/protos.py` | `GET .../proto/preflight`；finalize 映射 400 |
| `api/app/agents/prompt_loader.py` | 共享 `load_system_prompt(path)`（从 think_agent 抽出 `_parse_system_block`） |
| `api/app/agents/think_agent.py` | 改为 import `prompt_loader`（行为不变） |
| `services/ai_engine/prompts/doc_draft.yaml` | DocAgent 正文 system prompt |
| `services/ai_engine/prompts/doc_gaps.yaml` | DocAgent gaps JSON system prompt |
| `api/app/agents/doc_agent.py` | `DocAgent`：stream markdown、gaps JSON + 自愈 + 降级 |
| `api/app/schemas/doc.py` | `Gap` / `GapListIn`-style 内部模型（`DocGenerateOut`） |
| `api/app/services/doc_service.py` | `generate_doc(db, need_id, *, on_delta=None)`：校验 final、调 DocAgent、落库、置 `doc_ready` |
| `api/app/services/need_messages.py` | `gen_doc` 替换 DOC_STUB；调 `doc_service` 非流式 |
| `api/app/api/v1/needs.py` 或新 `api/app/api/v1/docs.py` | `POST /api/v1/needs/{need_id}/doc/generate`（JSON）、`POST .../doc/stream`（SSE） |
| `api/tests/test_proto_preflight.py` | 规则单测 |
| `api/tests/test_proto_finalize_preflight.py` | GET preflight + finalize 门禁 |
| `api/tests/test_doc_agent.py` | DocAgent 解析 / 自愈 / 降级（fake gateway） |
| `api/tests/test_doc_service.py` | final 校验、落库、doc_ready |
| `api/tests/test_doc_stream.py` | SSE 事件序列 |
| `web/src/lib/proto/preflight.ts` | 类型 + `getProtoPreflight` 调用封装（在 `lib/needs/client.ts` 或 `lib/proto`） |
| `web/src/components/proto-canvas/preflight-panel.tsx` | 展示 errors/warnings；error 时禁用定稿 |
| `web/src/components/proto-canvas/canvas-workspace.tsx` | 挂载 preflight；finalize 错误体展示 |
| `web/src/lib/needs/types.ts` | `DocGap`、`DocMessageMeta` |
| `web/src/lib/needs/doc-stream.ts` | 消费 `doc/stream` SSE（token 增量） |
| `web/src/components/need-workspace/doc-draft-card.tsx` | chat 内草稿卡：流式 markdown + gaps |
| `web/src/components/need-workspace/deep-tabs.tsx` | make?tab=doc 读取最新草稿与 gaps（替换 mock gaps） |

### Locked constants

| Name | Value |
|------|--------|
| `ORPHAN_ERROR_MIN` | `5` |
| Gap codes | `MISSING_ACCEPTANCE` · `UNCLEAR_SCOPE` · `NO_DECISION_LINK` · `GENERATION_FAILED` |
| Preflight issue codes | `BIND_INVALID` · `NAV_TARGET_MISSING` · `ORPHAN_THRESHOLD` · `ORPHAN_LOW` · `TREE_MISSING` |
| doc message role | `NeedMessageRole.doc`（已存在） |

---

### Task W3.1: Preflight pure function + pytest

**Files:**
- Create: `api/app/services/proto_preflight.py`
- Create: `api/app/schemas/proto_preflight.py`
- Create: `api/tests/test_proto_preflight.py`

**Interfaces:**
- Produces:
  - `PreflightIssue`: `severity: Literal["error","warning"]`, `code: str`, `message: str`, `ref: dict | None`
  - `PreflightResult`: `ok: bool`, `errors: list[PreflightIssue]`, `warnings: list[PreflightIssue]`
  - `def run_preflight(document: Mapping[str, Any]) -> PreflightResult`
  - `ORPHAN_ERROR_MIN = 5`

- [x] **Step 1: Write failing tests**

Create `api/tests/test_proto_preflight.py`:

```python
from __future__ import annotations

from app.services.proto_preflight import ORPHAN_ERROR_MIN, run_preflight


def _doc(
    *,
    pages: list[dict] | None = None,
    elements: list[dict] | None = None,
    layout_intent: str | None = "h5",
) -> dict:
    return {
        "layoutIntent": layout_intent,
        "pages": pages
        if pages is not None
        else [{"id": "p1", "name": "P1", "order": 0, "tree": {"id": "r", "type": "stack", "children": []}}],
        "elements": elements if elements is not None else [],
    }


def _el(eid: str, *, page: str = "p1", clause: str | None = "3.1", interactions=None) -> dict:
    row: dict = {"id": eid, "pageId": page, "docClauseId": clause, "props": {}}
    if interactions is not None:
        row["interactions"] = interactions
    return row


def _codes(issues: list) -> list[str]:
    return [i.code for i in issues]


def test_clean_document_ok() -> None:
    doc = _doc(elements=[_el("a"), _el("b")])
    result = run_preflight(doc)
    assert result.ok is True
    assert result.errors == []
    assert result.warnings == []


def test_bind_invalid_is_error() -> None:
    doc = _doc(
        pages=[
            {
                "id": "p1",
                "name": "P1",
                "order": 0,
                "tree": {
                    "id": "r",
                    "type": "stack",
                    "children": [{"id": "n1", "type": "button", "bindElementId": "missing"}],
                },
            }
        ],
        elements=[_el("a")],
    )
    result = run_preflight(doc)
    assert result.ok is False
    assert _codes(result.errors) == ["BIND_INVALID"]
    assert result.errors[0].ref == {"nodeId": "n1", "elementId": "missing"}


def test_bind_on_other_page_is_error() -> None:
    doc = _doc(
        pages=[
            {
                "id": "p1",
                "name": "P1",
                "order": 0,
                "tree": {
                    "id": "r",
                    "type": "stack",
                    "children": [{"id": "n1", "type": "button", "bindElementId": "b"}],
                },
            },
            {"id": "p2", "name": "P2", "order": 1, "tree": {"id": "r2", "type": "stack", "children": []}},
        ],
        elements=[_el("a", page="p1"), _el("b", page="p2")],
    )
    assert _codes(run_preflight(doc).errors) == ["BIND_INVALID"]


def test_navigate_target_missing_is_error() -> None:
    doc = _doc(
        elements=[
            _el(
                "a",
                interactions=[
                    {
                        "trigger": "click",
                        "actions": [{"kind": "navigate", "pageId": "nope"}],
                    }
                ],
            )
        ]
    )
    result = run_preflight(doc)
    assert _codes(result.errors) == ["NAV_TARGET_MISSING"]
    assert result.errors[0].ref == {"elementId": "a", "pageId": "nope"}


def test_orphan_threshold_error_at_five() -> None:
    elements = [_el(f"e{i}", clause=None) for i in range(ORPHAN_ERROR_MIN)]
    result = run_preflight(_doc(elements=elements))
    assert _codes(result.errors) == ["ORPHAN_THRESHOLD"]
    assert result.ok is False


def test_orphan_low_warning_at_four() -> None:
    elements = [_el(f"e{i}", clause=None) for i in range(ORPHAN_ERROR_MIN - 1)]
    result = run_preflight(_doc(elements=elements))
    assert result.ok is True
    assert _codes(result.warnings) == ["ORPHAN_LOW"]


def test_tree_missing_warning_when_layout_intent_set() -> None:
    doc = _doc(
        pages=[{"id": "p1", "name": "P1", "order": 0}],
        elements=[_el("a")],
        layout_intent="h5",
    )
    result = run_preflight(doc)
    assert result.ok is True
    assert _codes(result.warnings) == ["TREE_MISSING"]
    assert result.warnings[0].ref == {"pageId": "p1"}


def test_no_tree_warning_without_layout_intent() -> None:
    doc = _doc(
        pages=[{"id": "p1", "name": "P1", "order": 0}],
        elements=[_el("a")],
        layout_intent=None,
    )
    assert run_preflight(doc).warnings == []
```

- [x] **Step 2: Run tests — expect FAIL**

Run: `cd api && .venv/bin/pytest tests/test_proto_preflight.py -v`
Expected: FAIL with `ModuleNotFoundError: app.services.proto_preflight`

- [x] **Step 3: Implement schema + pure function**

Create `api/app/schemas/proto_preflight.py`:

```python
from __future__ import annotations

from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, ConfigDict


class PreflightIssue(BaseModel):
    model_config = ConfigDict(frozen=True)

    severity: Literal["error", "warning"]
    code: str
    message: str
    ref: Optional[Dict[str, Any]] = None


class PreflightOut(BaseModel):
    ok: bool
    errors: List[PreflightIssue]
    warnings: List[PreflightIssue]
```

Create `api/app/services/proto_preflight.py`:

```python
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Dict, List, Mapping, Optional

from app.schemas.proto_preflight import PreflightIssue

ORPHAN_ERROR_MIN = 5


@dataclass
class PreflightResult:
    errors: List[PreflightIssue] = field(default_factory=list)
    warnings: List[PreflightIssue] = field(default_factory=list)

    @property
    def ok(self) -> bool:
        return len(self.errors) == 0


def _issue(
    severity: str, code: str, message: str, ref: Optional[Dict[str, Any]] = None
) -> PreflightIssue:
    return PreflightIssue(severity=severity, code=code, message=message, ref=ref)


def _walk_tree(node: Mapping[str, Any]) -> List[Mapping[str, Any]]:
    out: List[Mapping[str, Any]] = [node]
    for child in node.get("children") or []:
        out.extend(_walk_tree(child))
    return out


def run_preflight(document: Mapping[str, Any]) -> PreflightResult:
    result = PreflightResult()
    pages: List[Mapping[str, Any]] = list(document.get("pages") or [])
    elements: List[Mapping[str, Any]] = list(document.get("elements") or [])
    page_ids = {str(p.get("id")) for p in pages}
    element_page: Dict[str, str] = {
        str(e.get("id")): str(e.get("pageId")) for e in elements
    }
    layout_intent = document.get("layoutIntent")

    for page in pages:
        page_id = str(page.get("id"))
        tree = page.get("tree")
        if tree is None:
            if layout_intent:
                result.warnings.append(
                    _issue(
                        "warning",
                        "TREE_MISSING",
                        f"页面 {page.get('name', page_id)} 缺少结构树",
                        {"pageId": page_id},
                    )
                )
            continue
        for node in _walk_tree(tree):
            bind = node.get("bindElementId")
            if not bind:
                continue
            if element_page.get(str(bind)) != page_id:
                result.errors.append(
                    _issue(
                        "error",
                        "BIND_INVALID",
                        f"节点 {node.get('id')} 绑定的元素 {bind} 不存在或不在本页",
                        {"nodeId": str(node.get("id")), "elementId": str(bind)},
                    )
                )

    for element in elements:
        for interaction in element.get("interactions") or []:
            for action in interaction.get("actions") or []:
                if action.get("kind") != "navigate":
                    continue
                target = str(action.get("pageId"))
                if target not in page_ids:
                    result.errors.append(
                        _issue(
                            "error",
                            "NAV_TARGET_MISSING",
                            f"元素 {element.get('id')} 跳转目标页 {target} 不存在",
                            {"elementId": str(element.get("id")), "pageId": target},
                        )
                    )

    orphan_count = sum(1 for e in elements if not e.get("docClauseId"))
    if orphan_count >= ORPHAN_ERROR_MIN:
        result.errors.append(
            _issue(
                "error",
                "ORPHAN_THRESHOLD",
                f"{orphan_count} 个元素未关联条款（阈值 {ORPHAN_ERROR_MIN}）",
            )
        )
    elif orphan_count > 0:
        result.warnings.append(
            _issue(
                "warning",
                "ORPHAN_LOW",
                f"{orphan_count} 个元素未关联条款",
            )
        )
    return result
```

- [x] **Step 4: Run tests — expect PASS**

Run: `cd api && .venv/bin/pytest tests/test_proto_preflight.py -v`
Expected: 8 passed

- [x] **Step 5: Stop for human Pass**

冒烟：无 UI。自动化：8/8 pytest。  
建议 commit：`feat(api): proto preflight rules for finalize gate`

**Do not commit until Pass.**

---

### Task W3.2: Preflight GET + finalize gate + pytest

**Files:**
- Modify: `api/app/services/proto_service.py`
- Modify: `api/app/api/v1/protos.py`
- Modify: `api/app/services/need_messages.py`（`finalize_proto` 分支捕获 `ProtoPreflightFailed`）
- Modify: `api/app/agents/proto_fixture.py`（stub 元素补 `docClauseId`，见下）
- Create: `api/tests/test_proto_finalize_preflight.py`

**Decision (2026-12-02, human A):** stub fixture 元素原先 `docClauseId` 全为 `null`，会触发 `ORPHAN_THRESHOLD`。采用 A：在 `proto_fixture.py` 为每个元素补示例条款号（h5 与 admin 各元素，形如 `"3.1"`…`"3.4"`，仅 stub 示例数据）。门禁规则与阈值不变；现有测试不得为通过而放宽规则。若某既有测试断言依赖 `docClauseId is None`，在 Pass 报告中列出并说明，不擅自改断言。

**NeedChat 异常处理：** `need_messages.py` 的 `finalize_proto` 分支捕获 `ProtoPreflightFailed` → `db.rollback()` 后新增 `NeedMessage(role=system, content="定稿未通过：存在 N 个阻断问题，请先在画布修复后再定稿。", meta={"command":"finalize_proto","preflightFailed":true})` 并 commit，返回 `(user, reply)`，不抛异常。

**既有失败基线：** 实现前后各跑一次全量 `cd api && .venv/bin/pytest -q`。在 Pass 报告中列出：基线已失败（与本任务无关）的测试名，以及本任务新增失败的测试名（应为 0）。基线可通过 `git worktree add /tmp/pm-base e95f45d` 在干净副本跑，不要 stash 当前工作区。

**Interfaces:**
- Consumes: `run_preflight`, `PreflightResult` (W3.1)
- Produces:
  - `class ProtoPreflightFailed(Exception)` with attribute `result: PreflightResult`
  - `def get_preflight(db, need_id) -> PreflightResult` (raises `NeedNotFound` / `ProtoNotFound`)
  - `finalize_proto` 在 `row.status != final` 分支前：若 `row.status == explore` 且 preflight 有 error → `raise ProtoPreflightFailed(result)`；已 final 幂等不变
  - Route `GET /api/v1/needs/{need_id}/proto/preflight` → `PreflightOut`
  - finalize 路由：`ProtoPreflightFailed` → `HTTPException(400, detail={"code":"PROTO_PREFLIGHT_FAILED","errors":[...],"warnings":[...]})`

- [x] **Step 1: Write failing test**

Create `api/tests/test_proto_finalize_preflight.py` (reuse `_attach` + stub gateway fixture from `test_proto_gen_plus.py`):

```python
from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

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


def _attach(client: TestClient, title: str = "Pre") -> str:
    thread_id = client.post("/api/v1/threads", json={"title": title}).json()["id"]
    client.patch(f"/api/v1/threads/{thread_id}", json={"picked": ["点A"]})
    return client.post(
        f"/api/v1/threads/{thread_id}/attach-need",
        json={"title": title, "biz_code": "main_app"},
    ).json()["need_id"]


def test_get_preflight_clean_h5_ok(client: TestClient) -> None:
    need_id = _attach(client)
    client.post(f"/api/v1/needs/{need_id}/proto/generate")
    res = client.get(f"/api/v1/needs/{need_id}/proto/preflight")
    assert res.status_code == 200
    body = res.json()
    assert body["ok"] is True
    assert body["errors"] == []


def test_finalize_blocked_by_orphan_threshold(client: TestClient) -> None:
    need_id = _attach(client)
    client.post(f"/api/v1/needs/{need_id}/proto/generate")
    doc = client.get(f"/api/v1/needs/{need_id}/proto").json()["document"]
    for el in doc["elements"]:
        el["docClauseId"] = None
    client.patch(f"/api/v1/needs/{need_id}/proto", json={"document": doc})

    res = client.post(f"/api/v1/needs/{need_id}/proto/finalize")
    assert res.status_code == 400
    detail = res.json()["detail"]
    assert detail["code"] == "PROTO_PREFLIGHT_FAILED"
    assert any(e["code"] == "ORPHAN_THRESHOLD" for e in detail["errors"])
    still = client.get(f"/api/v1/needs/{need_id}/proto").json()["document"]
    assert still["status"] == "explore"


def test_finalize_allowed_with_warning_only(client: TestClient) -> None:
    need_id = _attach(client)
    client.post(f"/api/v1/needs/{need_id}/proto/generate")
    doc = client.get(f"/api/v1/needs/{need_id}/proto").json()["document"]
    doc["elements"][0]["docClauseId"] = None
    client.patch(f"/api/v1/needs/{need_id}/proto", json={"document": doc})

    res = client.post(f"/api/v1/needs/{need_id}/proto/finalize")
    assert res.status_code == 200
    assert res.json()["proto"]["document"]["status"] == "final"
```

- [x] **Step 2: Run tests — expect FAIL**

Run: `cd api && .venv/bin/pytest tests/test_proto_finalize_preflight.py -v`
Expected: FAIL (404 on `/proto/preflight`; finalize not blocked)

- [x] **Step 3: Implement service + route**

In `api/app/services/proto_service.py` add (near other exceptions):

```python
from app.services.proto_preflight import PreflightResult, run_preflight


class ProtoPreflightFailed(Exception):
    def __init__(self, result: PreflightResult) -> None:
        super().__init__("PROTO_PREFLIGHT_FAILED")
        self.result = result


def get_preflight(db: Session, need_id: str) -> PreflightResult:
    if db.get(Need, need_id) is None:
        raise NeedNotFound
    row = db.query(Proto).filter(Proto.need_id == need_id).one_or_none()
    if row is None:
        raise ProtoNotFound
    return run_preflight(dict(row.document or {}))
```

In `finalize_proto`, after the `if row.status == ProtoStatus.final:` early return and before `row.status = ProtoStatus.final`:

```python
    result = run_preflight(dict(row.document or {}))
    if not result.ok:
        raise ProtoPreflightFailed(result)
```

In `api/app/api/v1/protos.py`:

```python
from app.schemas.proto_preflight import PreflightOut
from app.services.proto_service import ProtoPreflightFailed, get_preflight


@router.get("/{need_id}/proto/preflight", response_model=PreflightOut)
def get_proto_preflight(need_id: str, db: Session = Depends(get_db)) -> PreflightOut:
    try:
        result = get_preflight(db, need_id)
    except NeedNotFound as exc:
        raise HTTPException(status_code=404, detail="NEED_NOT_FOUND") from exc
    except ProtoNotFound as exc:
        raise HTTPException(status_code=404, detail="PROTO_NOT_FOUND") from exc
    return PreflightOut(ok=result.ok, errors=result.errors, warnings=result.warnings)
```

In `post_finalize_proto`, add:

```python
    except ProtoPreflightFailed as exc:
        raise HTTPException(
            status_code=400,
            detail={
                "code": "PROTO_PREFLIGHT_FAILED",
                "errors": [i.model_dump() for i in exc.result.errors],
                "warnings": [i.model_dump() for i in exc.result.warnings],
            },
        ) from exc
```

Note: `NeedNotFound` import in `protos.py` already exists if route uses it; reuse.

- [x] **Step 4: Run tests — expect PASS**

Run:
```bash
cd api && .venv/bin/pytest tests/test_proto_finalize_preflight.py tests/test_proto.py tests/test_proto_gen_plus.py tests/test_proto_edit.py -v
```
Expected: all PASS（既有 finalize 测试若断言 finalize 无条件成功，需在 Pass 报告中说明并修正 fixture）

- [x] **Step 5: Stop for human Pass**

冒烟：`curl` GET preflight；造 orphan≥5 → finalize 400。  
建议 commit：`feat(api): gate proto finalize on preflight errors`

**Do not commit until Pass.**

---

### Task W3.3: FE preflight panel + finalize gating

**Files:**
- Create: `web/src/lib/proto/preflight.ts`
- Create: `web/src/components/proto-canvas/preflight-panel.tsx`
- Modify: `web/src/lib/needs/client.ts`（新增 `getProtoPreflight`；`finalizeProtoApi` 错误体透出）
- Modify: `web/src/components/proto-canvas/canvas-workspace.tsx`（或已拆分的 `canvas-mode-toolbar.tsx` 同级，保持 ≤500 行）
- Create: `web/src/lib/proto/preflight.test.ts`

**Interfaces:**
- Produces:
  - `export type PreflightIssue = { severity: "error" | "warning"; code: string; message: string; ref?: Record<string, string> }`
  - `export type PreflightResult = { ok: boolean; errors: PreflightIssue[]; warnings: PreflightIssue[] }`
  - `getProtoPreflight(needId: string): Promise<PreflightResult>`
  - `PreflightPanel` props: `result: PreflightResult | null`, `loading: boolean`, `onRefresh: () => void`
- Consumes: W3.2 `GET .../proto/preflight` and finalize 400 `detail` shape

- [x] **Step 1: Write failing Vitest**

Create `web/src/lib/proto/preflight.test.ts`:

```typescript
import { describe, expect, it } from "vitest"
import { summarizePreflight } from "./preflight"
import type { PreflightResult } from "./preflight"

describe("summarizePreflight", () => {
  it("is blocked when errors exist", () => {
    const result: PreflightResult = {
      ok: false,
      errors: [{ severity: "error", code: "ORPHAN_THRESHOLD", message: "x" }],
      warnings: [],
    }
    expect(summarizePreflight(result).canFinalize).toBe(false)
  })

  it("allows finalize when only warnings", () => {
    const result: PreflightResult = {
      ok: true,
      errors: [],
      warnings: [{ severity: "warning", code: "ORPHAN_LOW", message: "y" }],
    }
    const summary = summarizePreflight(result)
    expect(summary.canFinalize).toBe(true)
    expect(summary.warningCount).toBe(1)
  })
})
```

- [x] **Step 2: Run — expect FAIL**

Run: `cd web && npx vitest run src/lib/proto/preflight.test.ts`
Expected: FAIL（module missing）

- [x] **Step 3: Implement**

`web/src/lib/proto/preflight.ts`:

```typescript
export type PreflightSeverity = "error" | "warning"

export type PreflightIssue = {
  severity: PreflightSeverity
  code: string
  message: string
  ref?: Record<string, string>
}

export type PreflightResult = {
  ok: boolean
  errors: PreflightIssue[]
  warnings: PreflightIssue[]
}

export type PreflightSummary = {
  canFinalize: boolean
  errorCount: number
  warningCount: number
}

export const summarizePreflight = (result: PreflightResult): PreflightSummary => ({
  canFinalize: result.errors.length === 0,
  errorCount: result.errors.length,
  warningCount: result.warnings.length,
})
```

`web/src/lib/needs/client.ts` 新增（与现有 `apiFetch` 风格一致）：

```typescript
import type { PreflightResult } from "@/lib/proto/preflight"

export const getProtoPreflight = (needId: string) =>
  apiFetch<PreflightResult>(
    `/api/v1/needs/${encodeURIComponent(needId)}/proto/preflight`
  )
```

`preflight-panel.tsx`: 展示 errors（红）与 warnings（琥珀）列表；`result` 为 null 时显示「检查中…」；errors 为空且 warnings 为空时显示「检查通过」。使用 shadcn `Badge` / `Button`，无内联 CSS。

`canvas-workspace.tsx`：进入画布与 document 变化后拉取 preflight；定稿按钮 `disabled={!summary.canFinalize}`；finalize 失败时若 `detail.code === "PROTO_PREFLIGHT_FAILED"`，用 `appToast.info` 文案「存在阻断问题，请先修复」并刷新 preflight。

- [x] **Step 4: Run — expect PASS**

Run:
```bash
cd web && npx vitest run src/lib/proto/preflight.test.ts && npx tsc --noEmit
```

- [x] **Step 5: Stop for human Pass**

冒烟：造 orphan≥5 → 定稿按钮禁用且面板显示 error；补 `docClauseId` → 可定稿。  
建议 commit：`feat(web): proto preflight panel and finalize gating`

**Do not commit until Pass.**

---

### Task W3.4: DocAgent core + prompts + pytest

**Files:**
- Create: `api/app/agents/prompt_loader.py`
- Modify: `api/app/agents/think_agent.py`（import `load_system_prompt`，删除内部 `_parse_system_block` 实现，行为不变）
- Create: `services/ai_engine/prompts/doc_draft.yaml`
- Create: `services/ai_engine/prompts/doc_gaps.yaml`
- Create: `api/app/schemas/doc.py`
- Create: `api/app/agents/doc_agent.py`
- Create: `api/tests/test_doc_agent.py`

**Interfaces:**
- Produces:
  - `load_system_prompt(path: Path) -> str`（与 think 行为一致；`lru_cache` 在调用方）
  - `class Gap(BaseModel)`: `code: Literal["MISSING_ACCEPTANCE","UNCLEAR_SCOPE","NO_DECISION_LINK","GENERATION_FAILED"]`, `message: str`, `ref: Optional[dict[str, str]] = None`
  - `class DocAgentInput`: `decision: dict | None`, `document: dict`
  - `class DocAgent`:
    - `def build_draft_messages(inp: DocAgentInput) -> list[dict[str, str]]`
    - `def stream_markdown(gateway, inp, on_delta: Callable[[str], None] | None = None) -> str`（返回完整 markdown；默认 `chat_stream`）
    - `def generate_gaps(gateway, inp, markdown: str) -> list[Gap]`（`chat` + JSON；解析失败自愈 1 次；仍失败 → `[Gap(code="GENERATION_FAILED", message=...)]`）
    - `NO_DECISION_LINK`：`decision is None` 时由代码追加（不交给模型）

- [x] **Step 1: Write failing tests**

Create `api/tests/test_doc_agent.py`:

```python
from __future__ import annotations

from typing import Any, Callable, Iterator

from app.agents.doc_agent import DocAgent, DocAgentInput


class FakeGateway:
    def __init__(self, stream_chunks: list[str], json_replies: list[str]) -> None:
        self._stream_chunks = stream_chunks
        self._json_replies = list(json_replies)
        self.chat_calls = 0

    def chat_stream(self, messages: list[dict[str, str]], **_: Any) -> Iterator[str]:
        yield from self._stream_chunks

    def chat(self, messages: list[dict[str, str]], **_: Any) -> dict[str, Any]:
        self.chat_calls += 1
        text = self._json_replies.pop(0) if self._json_replies else "not json"
        return {"choices": [{"message": {"content": text}}]}


def _inp(decision: dict | None = None) -> DocAgentInput:
    return DocAgentInput(
        decision=decision,
        document={"pages": [], "elements": [], "layoutIntent": "h5"},
    )


def test_stream_markdown_collects_deltas() -> None:
    gw = FakeGateway(["# 需求", "文档"], [])
    seen: list[str] = []
    md = DocAgent.stream_markdown(gw, _inp({"title": "T"}), on_delta=seen.append)
    assert md == "# 需求文档"
    assert seen == ["# 需求", "文档"]


def test_generate_gaps_parses_json() -> None:
    gw = FakeGateway([], ['[{"code":"MISSING_ACCEPTANCE","message":"缺验收标准"}]'])
    gaps = DocAgent.generate_gaps(gw, _inp({"title": "T"}), "# x")
    assert [g.code for g in gaps] == ["MISSING_ACCEPTANCE"]


def test_generate_gaps_self_corrects_once() -> None:
    gw = FakeGateway(
        [],
        ["oops not json", '[{"code":"UNCLEAR_SCOPE","message":"范围不清"}]'],
    )
    gaps = DocAgent.generate_gaps(gw, _inp({"title": "T"}), "# x")
    assert gw.chat_calls == 2
    assert [g.code for g in gaps] == ["UNCLEAR_SCOPE"]


def test_generate_gaps_degrades_after_two_failures() -> None:
    gw = FakeGateway([], ["bad", "still bad"])
    gaps = DocAgent.generate_gaps(gw, _inp({"title": "T"}), "# x")
    assert [g.code for g in gaps] == ["GENERATION_FAILED"]


def test_no_decision_appends_no_decision_link() -> None:
    gw = FakeGateway([], ["[]"])
    gaps = DocAgent.generate_gaps(gw, _inp(None), "# x")
    assert "NO_DECISION_LINK" in [g.code for g in gaps]
```

- [x] **Step 2: Run — expect FAIL**

Run: `cd api && .venv/bin/pytest tests/test_doc_agent.py -v`
Expected: FAIL（module missing）

- [x] **Step 3: Implement**

`services/ai_engine/prompts/doc_draft.yaml`:

```yaml
system: |
  你是需求文档撰写助手。根据给定的决策摘要与已定稿原型结构，输出中文 Markdown 需求文档草稿。
  只输出 Markdown 正文，不要输出 JSON，不要使用代码围栏包裹全文。
  章节建议：背景、目标、范围、页面与交互概览、验收要点。
```

`services/ai_engine/prompts/doc_gaps.yaml`:

```yaml
system: |
  你是需求文档审阅助手。根据给定的需求文档草稿，列出内容缺口。
  只输出 JSON 数组，每项形如 {"code": "...", "message": "...", "ref": {}}。
  code 只能是 MISSING_ACCEPTANCE、UNCLEAR_SCOPE 之一；不要输出其他字段；无缺口输出 []。
```

`api/app/agents/prompt_loader.py`:

```python
from __future__ import annotations

import textwrap
from pathlib import Path
from typing import List


def parse_system_block(text: str) -> str:
    lines = text.splitlines()
    for index, line in enumerate(lines):
        if not line.startswith("system:"):
            continue
        header = line[len("system:") :].strip()
        if header not in ("|", "|-", "|+", ">", ">-", ">+"):
            inline = header.strip("\"'")
            if inline:
                return inline
            raise ValueError("prompt: `system` must be a block scalar")
        block: List[str] = []
        for body in lines[index + 1 :]:
            if body.strip() and not body[0].isspace():
                break
            block.append(body)
        system = textwrap.dedent("\n".join(block)).strip()
        if system:
            return system
        break
    raise ValueError("prompt: missing non-empty `system` field")


def load_system_prompt(path: Path) -> str:
    return parse_system_block(path.read_text(encoding="utf-8"))
```

`think_agent.py`：将 `_parse_system_block` 与 `load_think_system_prompt` 改为调用 `prompt_loader.parse_system_block`（保留 `load_think_system_prompt` 函数名与 `lru_cache`）。

`api/app/schemas/doc.py`:

```python
from __future__ import annotations

from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel

GapCode = Literal[
    "MISSING_ACCEPTANCE",
    "UNCLEAR_SCOPE",
    "NO_DECISION_LINK",
    "GENERATION_FAILED",
]


class Gap(BaseModel):
    code: GapCode
    message: str
    ref: Optional[Dict[str, str]] = None


class DocAgentInput(BaseModel):
    decision: Optional[Dict[str, Any]] = None
    document: Dict[str, Any]
```

`api/app/agents/doc_agent.py`（核心逻辑）：

```python
from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional

from pydantic import TypeAdapter, ValidationError

from app.agents.prompt_loader import load_system_prompt
from app.config import get_settings
from app.schemas.doc import DocAgentInput, Gap

_REPO_ROOT = Path(__file__).resolve().parents[3]
DOC_DRAFT_PROMPT_PATH = _REPO_ROOT / "services" / "ai_engine" / "prompts" / "doc_draft.yaml"
DOC_GAPS_PROMPT_PATH = _REPO_ROOT / "services" / "ai_engine" / "prompts" / "doc_gaps.yaml"
_GAPS_ADAPTER = TypeAdapter(List[Gap])


@lru_cache(maxsize=1)
def _draft_system() -> str:
    return load_system_prompt(DOC_DRAFT_PROMPT_PATH)


@lru_cache(maxsize=1)
def _gaps_system() -> str:
    return load_system_prompt(DOC_GAPS_PROMPT_PATH)


def _context_block(inp: DocAgentInput) -> str:
    decision = json.dumps(inp.decision or {}, ensure_ascii=False)
    document = json.dumps(inp.document, ensure_ascii=False)
    return f"决策摘要：{decision}\n原型文档：{document}"


class DocAgent:
    @staticmethod
    def build_draft_messages(inp: DocAgentInput) -> List[Dict[str, str]]:
        return [
            {"role": "system", "content": _draft_system()},
            {"role": "user", "content": _context_block(inp)},
        ]

    @staticmethod
    def iter_markdown(gateway: Any, inp: DocAgentInput) -> Iterator[str]:
        max_tokens = get_settings().pm_ai_chat_max_tokens
        yield from gateway.chat_stream(
            DocAgent.build_draft_messages(inp), max_tokens=max_tokens
        )

    @staticmethod
    def stream_markdown(
        gateway: Any,
        inp: DocAgentInput,
        on_delta: Optional[Callable[[str], None]] = None,
    ) -> str:
        parts: List[str] = []
        for delta in DocAgent.iter_markdown(gateway, inp):
            parts.append(delta)
            if on_delta is not None:
                on_delta(delta)
        return "".join(parts).strip()

    @staticmethod
    def generate_gaps(gateway: Any, inp: DocAgentInput, markdown: str) -> List[Gap]:
        messages: List[Dict[str, str]] = [
            {"role": "system", "content": _gaps_system()},
            {"role": "user", "content": markdown},
        ]
        gaps: List[Gap] = []
        last_error: Optional[str] = None
        for attempt in range(2):
            try:
                reply = gateway.chat(messages, max_tokens=get_settings().pm_ai_chat_max_tokens)
                text = (
                    reply.get("choices", [{}])[0].get("message", {}).get("content", "")
                ).strip()
                if text.startswith("```"):
                    text = text.split("\n", 1)[-1].rsplit("```", 1)[0].strip()
                gaps = list(_GAPS_ADAPTER.validate_json(text))
                last_error = None
                break
            except (json.JSONDecodeError, ValidationError, ValueError) as exc:
                last_error = str(exc)
                messages = messages + [
                    {
                        "role": "user",
                        "content": "上一输出无效，请只输出 JSON 数组，不要其他文字。",
                    }
                ]
        if last_error is not None:
            return [Gap(code="GENERATION_FAILED", message="缺口分析失败，请稍后重试")]
        if inp.decision is None and not any(g.code == "NO_DECISION_LINK" for g in gaps):
            gaps.append(Gap(code="NO_DECISION_LINK", message="未关联决策，无法核对结论依据"))
        return gaps
```

注意：`gateway.chat` 在 stub 模式返回非 JSON 文本，测试使用 `FakeGateway`，生产 stub 下 gaps 会降级为 `GENERATION_FAILED`（可接受，记录在 Pass 报告）。

- [x] **Step 4: Run — expect PASS**

Run:
```bash
cd api && .venv/bin/pytest tests/test_doc_agent.py tests/test_think_agent.py -v
```
Expected: all PASS（think 行为不变）

- [x] **Step 5: Stop for human Pass**

冒烟：无 UI。自动化：DocAgent 5 用例 + think 回归。  
建议 commit：`feat(api): DocAgent draft stream and gaps with self-correction`

**Do not commit until Pass.**

---

### Task W3.5: doc_service + NeedChat gen_doc + JSON endpoint + pytest

**Files:**
- Create: `api/app/services/doc_service.py`
- Modify: `api/app/services/need_messages.py`（`gen_doc` 分支替换 `DOC_STUB`；捕获 `DocGenerationFailed`）

**Error handling (added after W3.4 review, binding):**
- `generate_doc` 中凡 `AiGatewayError`（或其他 gateway/LLM 异常）→ 统一转为 `DocGenerationFailed`，**不**写 doc 消息、**不**置 `doc_ready`。
- NeedChat `gen_doc` 分支捕获 `DocGenerationFailed` → `db.rollback()` 后写一条 system 消息（content：`出文档失败，请稍后重试。`，meta：`{"command":"gen_doc","docGenerationFailed":true}`），commit，返回 `(user, reply)`，不抛异常（与 finalize 分支同一模式）。
- DocAgent 的 `generate_gaps` 已在内部处理 JSON 失败；`generate_doc` 不需要再包一层 JSON 逻辑。
- 持久化的 markdown 必须用 `stream_markdown` 的返回值（已 strip），不要拼接原始 delta。
- Create: `api/app/api/v1/docs.py`（`POST /api/v1/needs/{need_id}/doc/generate`）
- Modify: `api/app/main.py` 或 router 注册处（与其他 v1 router 一致）
- Create: `api/tests/test_doc_service.py`

**Interfaces:**
- Consumes: `DocAgent` (W3.4)，`get_ai_gateway`，`Proto` / `Need` / `Decision` / `NeedMessage`
- Produces:
  - `class ProtoNotFinal(Exception)`
  - `def build_doc_input(db, need_id) -> DocAgentInput`：`decision` 取 `Decision` 行转 dict（`title`, `decided`, `rejected`, `pending`, `sources`）；无则 `None`；`document` 为当前 final proto document
  - `def generate_doc(db, need_id, *, on_delta=None) -> tuple[NeedMessage, list[Gap]]`：
    1. `Need` 不存在 → `NeedNotFound`；Proto 不存在 → `ProtoNotFound`
    2. `row.status != final` → `ProtoNotFinal`
    3. `markdown = DocAgent.stream_markdown(...)`；`gaps = DocAgent.generate_gaps(...)`
    4. 若 `markdown` 为空 → `gaps=[GENERATION_FAILED]`，**不**置 `doc_ready`，**不**写 doc 消息，返回 `(None, gaps)`？→ 统一：抛 `DocGenerationFailed`
    5. 成功：插入 `NeedMessage(role=doc, content=markdown, meta={"command":"gen_doc","gaps":[g.model_dump() ...],"version":row.version})`；`need.doc_ready = True`；commit
  - 路由 `POST /api/v1/needs/{need_id}/doc/generate` → `{ "message": NeedMessageOut, "gaps": [...] }`；错误：`PROTO_NOT_FINAL` 400、`NEED_NOT_FOUND` 404、`PROTO_NOT_FOUND` 404、`DOC_GENERATION_FAILED` 502

- [x] **Step 1: Write failing tests**

Create `api/tests/test_doc_service.py`:

```python
from __future__ import annotations

from typing import Any, Iterator

import pytest
from fastapi.testclient import TestClient

from app.agents import gateway as gateway_mod
from app.config import get_settings


class _FakeGateway:
    def chat_stream(self, messages: list[dict[str, str]], **_: Any) -> Iterator[str]:
        yield "# 草稿"

    def chat(self, messages: list[dict[str, str]], **_: Any) -> dict[str, Any]:
        return {"choices": [{"message": {"content": "[]"}}]}


@pytest.fixture(autouse=True)
def _force_stub_gateway(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("PM_AI_GATEWAY_MODE", "stub")
    get_settings.cache_clear()
    gateway_mod.get_ai_gateway.cache_clear()
    yield
    get_settings.cache_clear()
    gateway_mod.get_ai_gateway.cache_clear()


@pytest.fixture
def fake_gateway(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(
        "app.services.doc_service.get_ai_gateway", lambda: _FakeGateway()
    )


def _attach(client: TestClient, title: str = "Doc") -> str:
    thread_id = client.post("/api/v1/threads", json={"title": title}).json()["id"]
    client.patch(f"/api/v1/threads/{thread_id}", json={"picked": ["点A"]})
    return client.post(
        f"/api/v1/threads/{thread_id}/attach-need",
        json={"title": title, "biz_code": "main_app"},
    ).json()["need_id"]


def test_generate_doc_rejected_when_not_final(client: TestClient, fake_gateway: None) -> None:
    need_id = _attach(client)
    client.post(f"/api/v1/needs/{need_id}/proto/generate")
    res = client.post(f"/api/v1/needs/{need_id}/doc/generate")
    assert res.status_code == 400
    assert res.json()["detail"] == "PROTO_NOT_FINAL"


def test_generate_doc_after_finalize_sets_doc_ready(client: TestClient, fake_gateway: None) -> None:
    need_id = _attach(client, "Doc2")
    client.post(f"/api/v1/needs/{need_id}/proto/generate")
    client.post(f"/api/v1/needs/{need_id}/proto/finalize")
    res = client.post(f"/api/v1/needs/{need_id}/doc/generate")
    assert res.status_code == 200
    body = res.json()
    assert body["message"]["role"] == "doc"
    assert body["message"]["content"] == "# 草稿"
    assert body["message"]["meta"]["command"] == "gen_doc"
    assert body["gaps"] == []
    needs = client.get(f"/api/v1/needs/{need_id}").json()
    assert needs["doc_ready"] is True


def test_need_chat_gen_doc_replaces_stub(client: TestClient, fake_gateway: None) -> None:
    need_id = _attach(client, "Doc3")
    client.post(f"/api/v1/needs/{need_id}/proto/generate")
    client.post(f"/api/v1/needs/{need_id}/proto/finalize")
    res = client.post(
        f"/api/v1/needs/{need_id}/messages",
        json={"content": "出文档", "client_command": "gen_doc"},
    )
    assert res.status_code in (200, 201)
    assert "已收到出文档请求" not in res.text
```

- [x] **Step 2: Run — expect FAIL**

Run: `cd api && .venv/bin/pytest tests/test_doc_service.py -v`
Expected: FAIL（404 on `/doc/generate`；stub 文案仍在）

- [x] **Step 3: Implement**

`api/app/services/doc_service.py`（新建）：

```python
from __future__ import annotations

from typing import Callable, List, Optional, Tuple

from sqlalchemy.orm import Session

from app.agents.doc_agent import DocAgent
from app.agents.gateway import get_ai_gateway
from app.models.decision import Decision
from app.models.need import Need
from app.models.need_message import NeedMessage, NeedMessageRole
from app.models.proto import Proto, ProtoStatus
from app.schemas.doc import DocAgentInput, Gap
from app.services.proto_service import NeedNotFound, ProtoNotFound


class ProtoNotFinal(Exception):
    pass


class DocGenerationFailed(Exception):
    pass


def _decision_dict(decision: Optional[Decision]) -> Optional[dict]:
    if decision is None:
        return None
    return {
        "title": decision.title,
        "decided": list(decision.decided or []),
        "rejected": list(decision.rejected or []),
        "pending": list(decision.pending or []),
        "sources": list(decision.sources or []),
    }


def build_doc_input(db: Session, need_id: str) -> DocAgentInput:
    if db.get(Need, need_id) is None:
        raise NeedNotFound
    row = db.query(Proto).filter(Proto.need_id == need_id).one_or_none()
    if row is None:
        raise ProtoNotFound
    if row.status != ProtoStatus.final:
        raise ProtoNotFinal
    decision = db.query(Decision).filter(Decision.need_id == need_id).one_or_none()
    return DocAgentInput(
        decision=_decision_dict(decision),
        document=dict(row.document or {}),
    )


def persist_doc_draft(
    db: Session, need_id: str, *, markdown: str, gaps: List[Gap], version: int
) -> NeedMessage:
    need = db.get(Need, need_id)
    if need is None:
        raise NeedNotFound
    message = NeedMessage(
        need_id=need_id,
        role=NeedMessageRole.doc,
        content=markdown,
        meta={
            "command": "gen_doc",
            "gaps": [g.model_dump() for g in gaps],
            "version": version,
        },
    )
    db.add(message)
    need.doc_ready = True
    db.commit()
    db.refresh(message)
    return message


def generate_doc(
    db: Session,
    need_id: str,
    *,
    on_delta: Optional[Callable[[str], None]] = None,
) -> Tuple[NeedMessage, List[Gap]]:
    inp = build_doc_input(db, need_id)
    row = db.query(Proto).filter(Proto.need_id == need_id).one()
    gateway = get_ai_gateway()
    markdown = DocAgent.stream_markdown(gateway, inp, on_delta=on_delta)
    if not markdown:
        raise DocGenerationFailed
    gaps = DocAgent.generate_gaps(gateway, inp, markdown)
    message = persist_doc_draft(
        db, need_id, markdown=markdown, gaps=gaps, version=row.version
    )
    return message, gaps
```

依赖说明：`Proto` / `ProtoStatus` 位于 `app.models.proto`（与 `proto_service.py` 现有 import 保持一致，实现时以实际路径为准并在 Pass 报告中注明）。`NeedNotFound` / `ProtoNotFound` 复用 `proto_service` 已定义的异常类。

`api/app/services/need_messages.py`：`gen_doc` 分支改为：

```python
    elif command == "gen_doc":
        from app.services.doc_service import ProtoNotFinal, generate_doc

        db.add(user)
        db.flush()
        try:
            message, _gaps = generate_doc(db, need_id)
        except ProtoNotFinal:
            db.rollback()
            raise
        db.refresh(user)
        return user, message
```

同时删除 `DOC_STUB` 常量（不再引用）。注意：`generate_doc` 内部会 commit，`user` 消息需在 commit 前已 `add`，故 `gen_doc` 分支先 `db.add(user)` 再调用（与 `finalize_proto` 分支一致）。

`api/app/api/v1/docs.py`（新建）：

```python
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.db import get_db
from app.schemas.doc import Gap
from app.schemas.need_message import NeedMessageOut
from app.services.doc_service import DocGenerationFailed, ProtoNotFinal, generate_doc
from app.services.proto_service import NeedNotFound, ProtoNotFound

router = APIRouter(prefix="/api/v1/needs", tags=["docs"])


@router.post("/{need_id}/doc/generate")
def post_generate_doc(need_id: str, db: Session = Depends(get_db)) -> dict:
    try:
        message, gaps = generate_doc(db, need_id)
    except NeedNotFound as exc:
        raise HTTPException(status_code=404, detail="NEED_NOT_FOUND") from exc
    except ProtoNotFound as exc:
        raise HTTPException(status_code=404, detail="PROTO_NOT_FOUND") from exc
    except ProtoNotFinal as exc:
        raise HTTPException(status_code=400, detail="PROTO_NOT_FINAL") from exc
    except DocGenerationFailed as exc:
        raise HTTPException(status_code=502, detail="DOC_GENERATION_FAILED") from exc
    return {
        "message": NeedMessageOut.model_validate(message).model_dump(by_alias=True),
        "gaps": [g.model_dump() for g in gaps],
    }
```

路由注册：与 `protos.py` 同一方式 `include_router`（实现时对照 `api/app/main.py` 或 `api/app/api/v1/__init__.py`）。`db.get_db` / `NeedMessageOut` 的实际模块路径以仓库为准。

- [x] **Step 4: Run — expect PASS**

Run:
```bash
cd api && .venv/bin/pytest tests/test_doc_service.py tests/test_need_messages.py tests/test_proto_finalize_preflight.py -v
```

- [x] **Step 5: Stop for human Pass**

冒烟：`curl` 非 final gen_doc → 400；final 后 gen_doc → `doc_ready=true`。  
建议 commit：`feat(api): generate proto-backed doc draft and doc_ready`

**Do not commit until Pass.**

---

### Task W3.6: SSE doc stream + pytest

**Files:**
- Modify: `api/app/api/v1/docs.py`（新增 `POST /{need_id}/doc/stream`）
- Modify: `api/app/services/doc_service.py`（若需：`persist_doc_draft(db, need_id, markdown, gaps)` 抽出复用）
- Create: `api/tests/test_doc_stream.py`

**Interfaces:**
- Consumes: `generate_doc` / `persist_doc_draft`，`DocAgent.stream_markdown` with `on_delta`
- SSE 事件（顺序）：`token {delta}`* → `gaps {gaps}` → `done {messageId}`；失败：`error {code,message}` 后结束（`code` ∈ `PROTO_NOT_FINAL` · `DOC_GENERATION_FAILED`）
- 流结束后才落库（与 `threads.py` 一致：用 `bind=db.get_bind()` 独立 Session 落库）

- [x] **Step 1: Write failing test**

Create `api/tests/test_doc_stream.py`:

```python
from __future__ import annotations

import json
from typing import Any, Iterator

import pytest
from fastapi.testclient import TestClient

from app.agents import gateway as gateway_mod
from app.config import get_settings


class _FakeGateway:
    def chat_stream(self, messages: list[dict[str, str]], **_: Any) -> Iterator[str]:
        yield "# 标题"
        yield "正文"

    def chat(self, messages: list[dict[str, str]], **_: Any) -> dict[str, Any]:
        return {"choices": [{"message": {"content": "[]"}}]}


@pytest.fixture(autouse=True)
def _force_stub_gateway(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("PM_AI_GATEWAY_MODE", "stub")
    get_settings.cache_clear()
    gateway_mod.get_ai_gateway.cache_clear()
    monkeypatch.setattr("app.api.v1.docs.get_ai_gateway", lambda: _FakeGateway())
    yield
    get_settings.cache_clear()
    gateway_mod.get_ai_gateway.cache_clear()


def _attach(client: TestClient, title: str = "Stream") -> str:
    thread_id = client.post("/api/v1/threads", json={"title": title}).json()["id"]
    client.patch(f"/api/v1/threads/{thread_id}", json={"picked": ["点A"]})
    return client.post(
        f"/api/v1/threads/{thread_id}/attach-need",
        json={"title": title, "biz_code": "main_app"},
    ).json()["need_id"]


def _events(body: str) -> list[tuple[str, dict]]:
    out: list[tuple[str, dict]] = []
    for block in body.strip().split("\n\n"):
        event = ""
        data = ""
        for line in block.splitlines():
            if line.startswith("event:"):
                event = line[len("event:") :].strip()
            if line.startswith("data:"):
                data = line[len("data:") :].strip()
        if event:
            out.append((event, json.loads(data)))
    return out


def test_doc_stream_emits_tokens_gaps_done(client: TestClient) -> None:
    need_id = _attach(client)
    client.post(f"/api/v1/needs/{need_id}/proto/generate")
    client.post(f"/api/v1/needs/{need_id}/proto/finalize")
    res = client.post(f"/api/v1/needs/{need_id}/doc/stream")
    assert res.status_code == 200
    assert res.headers["content-type"].startswith("text/event-stream")
    events = _events(res.text)
    names = [name for name, _ in events]
    assert names[:2] == ["token", "token"]
    assert "gaps" in names
    assert names[-1] == "done"
    assert client.get(f"/api/v1/needs/{need_id}").json()["doc_ready"] is True


def test_doc_stream_error_when_not_final(client: TestClient) -> None:
    need_id = _attach(client, "Stream2")
    client.post(f"/api/v1/needs/{need_id}/proto/generate")
    res = client.post(f"/api/v1/needs/{need_id}/doc/stream")
    events = _events(res.text)
    assert events[-1][0] == "error"
    assert events[-1][1]["code"] == "PROTO_NOT_FINAL"
```

- [x] **Step 2: Run — expect FAIL**

Run: `cd api && .venv/bin/pytest tests/test_doc_stream.py -v`
Expected: FAIL（404）

- [x] **Step 3: Implement**

`docs.py` 新增 `POST /{need_id}/doc/stream`（SSE）。参照 `threads.py` 的 `_sse` 格式与 `bind=db.get_bind()` 独立 Session 模式：

```python
import json
from typing import Any, Dict, Iterator, List

from fastapi.responses import StreamingResponse
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session, sessionmaker

from app.agents.doc_agent import DocAgent
from app.agents.gateway import get_ai_gateway
from app.schemas.doc import DocAgentInput, Gap
from app.services.doc_service import (
    DocGenerationFailed,
    ProtoNotFinal,
    build_doc_input,
    persist_doc_draft,
)
from app.services.proto_service import NeedNotFound, ProtoNotFound


def _sse(event: str, data: Dict[str, Any]) -> str:
    return f"event: {event}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"


def _doc_event_stream(
    *,
    bind: Engine,
    need_id: str,
) -> Iterator[str]:
    session_factory = sessionmaker(bind=bind)
    session: Session = session_factory()
    try:
        try:
            inp: DocAgentInput = build_doc_input(session, need_id)
        except ProtoNotFinal:
            yield _sse("error", {"code": "PROTO_NOT_FINAL", "message": "原型未定稿"})
            return
        except (NeedNotFound, ProtoNotFound):
            yield _sse("error", {"code": "PROTO_NOT_FOUND", "message": "原型不存在"})
            return

        gateway = get_ai_gateway()
        parts: List[str] = []
        try:
            for delta in DocAgent.iter_markdown(gateway, inp):
                parts.append(delta)
                yield _sse("token", {"delta": delta})
        except Exception as exc:  # noqa: BLE001 — surface as SSE error
            yield _sse(
                "error",
                {"code": "DOC_GENERATION_FAILED", "message": str(exc)},
            )
            return

        markdown = "".join(parts).strip()
        if not markdown:
            yield _sse(
                "error",
                {"code": "DOC_GENERATION_FAILED", "message": "空草稿"},
            )
            return

        gaps: List[Gap] = DocAgent.generate_gaps(gateway, inp, markdown)
        yield _sse("gaps", {"gaps": [g.model_dump() for g in gaps]})

        from app.models.proto import Proto

        version = session.query(Proto).filter(Proto.need_id == need_id).one().version
        message = persist_doc_draft(
            session, need_id, markdown=markdown, gaps=gaps, version=version
        )
        yield _sse("done", {"messageId": str(message.id)})
    finally:
        session.close()


@router.post("/{need_id}/doc/stream")
def post_doc_stream(need_id: str, db: Session = Depends(get_db)) -> StreamingResponse:
    return StreamingResponse(
        _doc_event_stream(bind=db.get_bind(), need_id=need_id),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )
```

实现注意：
- 流内 `build_doc_input` 失败时 SSE 以 `error` 结束，不返回 HTTP 4xx（前端统一读流）。
- `DocAgent.generate_gaps` 为同步阻塞调用；如后续出现超时，改为 `asyncio.to_thread`，不在本波处理。
- `persist_doc_draft` 与 `generate_doc` 共用，保证 JSON 与 SSE 落库语义一致。

- [x] **Step 4: Run — expect PASS**

Run:
```bash
cd api && .venv/bin/pytest tests/test_doc_stream.py tests/test_doc_agent.py tests/test_doc_service.py -v
```

- [x] **Step 5: Stop for human Pass**

冒烟：`curl -N` 观察 token 增量与 done。  
建议 commit：`feat(api): SSE doc draft stream with gaps and persistence`

**Do not commit until Pass.**

---

### Task W3.7: FE draft card (chat) + SSE consumer

**Files:**
- Create: `web/src/lib/needs/doc-stream.ts`
- Create: `web/src/components/need-workspace/doc-draft-card.tsx`
- Modify: `web/src/lib/needs/types.ts`（`DocGap`、`DocMessageMeta`）
- Modify: `web/src/components/need-workspace/api-need-chat-composer.tsx` 或 chat 消息渲染处：`role === "doc"` 时渲染 `DocDraftCard`（以现有 chat 渲染分支为准，implementer 先 explore）
- Create: `web/src/lib/needs/doc-stream.test.ts`

**Interfaces:**
- Produces:
  - `type DocGap = { code: string; message: string; ref?: Record<string, string> }`
  - `type DocMessageMeta = { command: "gen_doc"; gaps: DocGap[]; version: number }`
  - `streamDocDraft(needId: string, handlers: { onToken: (delta: string) => void; onGaps: (gaps: DocGap[]) => void; onDone: (messageId: string) => void; onError: (code: string, message: string) => void }): Promise<void>`
- Consumes: W3.6 SSE 事件 `token` / `gaps` / `done` / `error`

- [x] **Step 1: Write failing Vitest**

Create `web/src/lib/needs/doc-stream.test.ts`:

```typescript
import { describe, expect, it } from "vitest"
import { parseSseBlock } from "./doc-stream"

describe("parseSseBlock", () => {
  it("parses event and json data", () => {
    const parsed = parseSseBlock('event: token\ndata: {"delta":"hi"}')
    expect(parsed).toEqual({ event: "token", data: { delta: "hi" } })
  })

  it("returns null for empty block", () => {
    expect(parseSseBlock("")).toBeNull()
  })
})
```

- [x] **Step 2: Run — expect FAIL**

Run: `cd web && npx vitest run src/lib/needs/doc-stream.test.ts`
Expected: FAIL（module missing）

- [x] **Step 3: Implement**

`doc-stream.ts`：

- `parseSseBlock(block: string): { event: string; data: unknown } | null`（不使用 `any`，`data` 用 `unknown` 后按 type guard 收窄）
- `streamDocDraft`：`fetch` POST `/api/v1/needs/{id}/doc/stream`，`ReadableStream` 按 `\n\n` 切块，分派 handlers；`fetch` 错误与非 200 → `onError("NETWORK", ...)`

`doc-draft-card.tsx`：流式显示 markdown 纯文本（打字机，`whitespace-pre-wrap`）；完成后列出 gaps（`code` 映射中文标签：MISSING_ACCEPTANCE「缺验收标准」等）；所有样式 Tailwind + shadcn `Card` / `Badge`。

- [x] **Step 4: Run — expect PASS**

Run:
```bash
cd web && npx vitest run src/lib/needs/doc-stream.test.ts && npx tsc --noEmit
```

- [x] **Step 5: Stop for human Pass**

冒烟：final 后 chat 点「出文档」→ 卡片逐字出现 → 结束后显示 gaps。  
建议 commit：`feat(web): stream doc draft card in need chat`

**Do not commit until Pass.**

---

### Task W3.8: make?tab=doc shows latest draft + gaps

**Files:**
- Modify: `web/src/components/need-workspace/deep-tabs.tsx`（doc tab：读取最新 `role=doc` 消息；替换 `mockDb.doc.gaps` 为真实 gaps；无草稿时保留现有空态 CTA）
- Modify: `web/src/lib/needs/client.ts`（若需：`listNeedMessages` 已有则复用，否则新增只读 `getLatestDocDraft(needId)` 从消息列表过滤）
- Create: `web/src/lib/needs/latest-doc.ts`（纯函数 `pickLatestDocMessage(messages)`）
- Create: `web/src/lib/needs/latest-doc.test.ts`

**Interfaces:**
- Produces:
  - `pickLatestDocMessage(messages: NeedMessageView[]): { content: string; gaps: DocGap[] } | null`
- Consumes: 现有 need messages 列表 API；`DocMessageMeta`

- [x] **Step 1: Write failing Vitest**

Create `web/src/lib/needs/latest-doc.test.ts`:

```typescript
import { describe, expect, it } from "vitest"
import { pickLatestDocMessage } from "./latest-doc"

describe("pickLatestDocMessage", () => {
  it("returns null when no doc role", () => {
    expect(pickLatestDocMessage([{ role: "user", content: "hi", meta: null }])).toBeNull()
  })

  it("returns latest doc content and gaps", () => {
    const result = pickLatestDocMessage([
      { role: "doc", content: "old", meta: { command: "gen_doc", gaps: [], version: 1 } },
      {
        role: "doc",
        content: "new",
        meta: {
          command: "gen_doc",
          gaps: [{ code: "UNCLEAR_SCOPE", message: "范围" }],
          version: 2,
        },
      },
    ])
    expect(result?.content).toBe("new")
    expect(result?.gaps[0]?.code).toBe("UNCLEAR_SCOPE")
  })
})
```

（`NeedMessageView` 类型以 `web/src/lib/needs/types.ts` 现有定义为准；implementer 若字段名不同，在 Pass 报告中说明映射。）

- [x] **Step 2: Run — expect FAIL**

Run: `cd web && npx vitest run src/lib/needs/latest-doc.test.ts`
Expected: FAIL

- [x] **Step 3: Implement**

`latest-doc.ts`：过滤 `role === "doc"`，取最后一条；`meta` 用 type guard 解析为 `DocMessageMeta`，缺失则 `gaps: []`。

`deep-tabs.tsx` doc tab：`docReady` 为 true 且存在草稿时渲染 markdown 纯文本 + gaps 列表；否则保持现有空态。

- [x] **Step 4: Run — expect PASS**

Run:
```bash
cd web && npx vitest run src/lib/needs/latest-doc.test.ts && npx tsc --noEmit
```

- [x] **Step 5: Stop for human Pass**

冒烟：定稿并出文档后打开 `make?tab=doc`，看到草稿与真实 gaps（非 mock）。  
建议 commit：`feat(web): show latest proto doc draft and gaps in doc tab`

**Do not commit until Pass.**

---

### Task W3.9: Docs closeout

**Files:**
- Modify: `docs/superpowers/specs/2026-12-02-proto-doc-gaps-design.md`（状态保持 Accepted；增加实现计划链接）
- Modify: `docs/superpowers/plans/2026-12-02-proto-doc-gaps.md`（勾选完成）
- Modify: `docs/superpowers/plans/2026-11-28-phase1-follow-on.md`（W3 行更新；列出 commits）

- [x] **Step 1: Spec 增加实现计划链接**（已有链接；本收口确认）
- [x] **Step 2: 勾选 W3.1–W3.8 已 Pass 步骤**
- [x] **Step 3: follow-on W3 行标注实现完成 + commits**
- [x] **Step 4: Stop for Pass** — 建议 commit：`docs(proto): close Proto-Doc+Gaps plan`

---

## Spec coverage

| Spec | Task |
|------|------|
| §3.1–3.2 PreflightIssue + 规则阈值 | W3.1 |
| §3.3 GET preflight + finalize 400 | W3.2 |
| §2 前端展示 preflight、禁用定稿 | W3.3 |
| §2 DocAgent + prompts/yaml | W3.4 |
| §3.5 Gap 枚举、§3.6 自愈与降级 | W3.4 |
| §3.3 gen_doc 要求 final、doc_ready | W3.5 |
| §2 SSE 长文 | W3.6 |
| §2 chat 卡片 + make?tab=doc | W3.7、W3.8 |
| §5 验收 D1–D4 | W3.1–W3.8 各 Pass；D4 为全量回归 |
| §6 文档 | W3.9 |

## Open items resolved in this plan

- 草稿/gaps 落库位置：`NeedMessage(role=doc)` + `meta`（无迁移）
- Gap code 枚举：见 Locked constants
- SSE 事件名：`token` / `gaps` / `done` / `error`

## Placeholder scan

- 无 TBD / TODO。
- 阈值、错误码、Gap 枚举、SSE 事件名均已锁定。
- 个别 import 路径（`app.models.proto`、`app.db.get_db`、`NeedMessageOut` 模块）以仓库现状为准，implementer 在 Pass 报告中注明实际路径。
