# Need-Pool Closure Implementation Plan

**Status**: NP.1–NP.7 complete (human Pass); mock seed needs remain for a later slice.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 把 `/make` 需求池接到真实 API，挂载后可见；工作区展示知识库引用；需求与会话可硬删（级联规则见规格）。

**Architecture:** 扩展既有 `serialize_need` / Need CRUD；新增 `DELETE /needs/{id}`、`DELETE /threads/{id}`、`GET /needs/{id}/library-refs`（从 `RetrievalLog` 按 `thread_id` + `source=chunk_ids` 反查，无新表）。前端 `MakeList` 读 API 并与 mock 演示行合并；工作区加引用区块；Think 轨与需求池加删除入口（二次确认）。

**Tech Stack:** FastAPI · SQLAlchemy · Pydantic · pytest · Next.js · TypeScript · Vitest · Tailwind · shadcn/ui

**Spec:** [`../specs/2026-12-02-need-pool-closure-design.md`](../specs/2026-12-02-need-pool-closure-design.md)

## Global Constraints

- 新建需求只经 `attach-need`；「＋新建需求」跳 `/think`
- mock 种子需求本轮保留，列表标注「演示」，不可删除；后续会话移除
- 知识库引用：复用 `RetrievalLog`，过滤 `effective_corpus_desc` 以 `source=chunk_ids` 开头；常量名 `CHUNK_INJECT_PREFIX = "source=chunk_ids"`
- 删需求：硬删；DB 级联清 `protos` / `need_messages` / `decisions`；`threads.need_id` SET NULL；服务端额外将解绑线程 `status` 置为 `ThreadStatus.open`；`retrieval_logs` 保留（允许悬挂 `need_id`）
- 删会话：`need_id` 非空 → **409** `THREAD_ATTACHED`；否则硬删（消息 CASCADE）
- 无 Alembic 迁移
- AI 仍只经 `AiGatewayAdapter`；本切片不新增 LLM 调用
- TS 禁止 `any`；单文件 ≤500 行；Tailwind only；FE 无分号（与邻接文件一致）
- Human Pass gate：每 Task 结束停止；**Pass 前不 commit**；Pass 输出：改动文件、自动化结果、冒烟、建议 commit

## File map

| Path | Responsibility |
|------|----------------|
| `api/app/schemas/need.py` | `NeedOut` 增加 `source_thread_id` / `source_thread_title` |
| `api/app/services/need_query.py` | `serialize_need` 附带来源线程 |
| `api/app/services/need_delete.py` | `delete_need` 服务（解绑线程 + delete） |
| `api/app/api/v1/needs.py` | `DELETE /{need_id}`；`GET /{need_id}/library-refs` |
| `api/app/services/need_library_refs.py` | 从 RetrievalLog 聚合引用 |
| `api/app/schemas/need_library_refs.py` | `LibraryRefOut` / list |
| `api/app/api/v1/threads.py` | `DELETE /{thread_id}` |
| `api/tests/test_need_pool_closure.py` | 列表来源字段、refs、双删除 |
| `web/src/lib/needs/client.ts` | `listNeeds` / `deleteNeed` / `listNeedLibraryRefs` |
| `web/src/lib/needs/types.ts` | 类型扩展 |
| `web/src/lib/think/client.ts` | `deleteThread` |
| `web/src/components/need-workspace/make-list.tsx` | API 列表 + mock 合并 + 删除 |
| `web/src/components/need-workspace/library-refs-panel.tsx` | 引用区块 |
| `web/src/components/need-workspace/api-need-workspace.tsx` | 挂载引用面板 |
| `web/src/components/think/thread-rail.tsx`（或旁路菜单） | 删除会话入口 |
| `web/src/lib/needs/make-list-rows.ts` + `.test.ts` | 合并 API/mock 的纯函数 |

## Locked constants

- `CHUNK_INJECT_PREFIX = "source=chunk_ids"`（与 `chunk_inject.write_chunk_inject_log` 写入前缀一致）
- Error codes: `NEED_NOT_FOUND` · `THREAD_NOT_FOUND` · `THREAD_ATTACHED`
- HTTP: delete success **204**；attached thread **409**

---

### Task NP.1: NeedOut 附带来源线程 + serialize

**Files:**
- Modify: `api/app/schemas/need.py`
- Modify: `api/app/services/need_query.py`
- Create: `api/tests/test_need_pool_closure.py`（先写列表来源字段用例）

**Interfaces:**
- Produces: `NeedOut.source_thread_id: Optional[str]`、`source_thread_title: Optional[str]`（无来源则为 `null`）
- Consumes: `Thread` where `need_id == need.id`（一需求至多一条挂载线程；若多条取 `updated_at` 最新）

- [x] **Step 1: Write failing test**

```python
def test_list_needs_includes_source_thread(client: TestClient) -> None:
    thread_id = client.post("/api/v1/threads", json={"title": "退款流程?"}).json()["id"]
    client.patch(f"/api/v1/threads/{thread_id}", json={"picked": ["点A"]})
    need_id = client.post(
        f"/api/v1/threads/{thread_id}/attach-need",
        json={"title": "退款", "biz_code": "main_app"},
    ).json()["need_id"]
    res = client.get("/api/v1/needs")
    assert res.status_code == 200
    item = next(i for i in res.json()["items"] if i["id"] == need_id)
    assert item["source_thread_id"] == thread_id
    assert "退款" in (item["source_thread_title"] or "")
```

- [x] **Step 2: Run — expect FAIL**（缺字段）

Run: `cd api && PM_AI_GATEWAY_MODE=stub .venv/bin/pytest tests/test_need_pool_closure.py::test_list_needs_includes_source_thread -q`

- [x] **Step 3: Implement**

在 `NeedOut` 增加可选字段；在 `serialize_need` 内查询：

```python
from sqlalchemy import select
from app.models.thread import Thread

thread = db.scalar(
    select(Thread)
    .where(Thread.need_id == need.id)
    .order_by(Thread.updated_at.desc())
    .limit(1)
)
# ...
"source_thread_id": str(thread.id) if thread else None,
"source_thread_title": thread.title if thread else None,
```

- [x] **Step 4: Run — expect PASS**

- [x] **Step 5: Stop for human Pass**

建议 commit：`feat(api): attach source thread fields on NeedOut`

**Do not commit until Pass.**

---

### Task NP.2: DELETE need + DELETE thread

**Files:**
- Create: `api/app/services/need_delete.py`
- Modify: `api/app/api/v1/needs.py`
- Modify: `api/app/api/v1/threads.py`
- Modify: `api/tests/test_need_pool_closure.py`

**Interfaces:**
- Produces:
  - `delete_need(db, need_id) -> None` raises `NeedNotFound`（复用 `proto_service.NeedNotFound` 或本地同类）
  - 路由 `DELETE /needs/{need_id}` → 204
  - 路由 `DELETE /threads/{thread_id}` → 204 或 409 `{"detail":"THREAD_ATTACHED"}`

- [x] **Step 1: Write failing tests**

```python
def test_delete_need_cascades_and_unbinds_thread(client: TestClient) -> None:
    # attach → generate proto → delete need
    # assert GET need 404; GET proto 404; thread still exists with need_id null and status open

def test_delete_thread_rejects_when_attached(client: TestClient) -> None:
    # attach then DELETE thread → 409 THREAD_ATTACHED

def test_delete_unattached_thread_ok(client: TestClient) -> None:
    # create thread, no attach, DELETE → 204; GET thread 404
```

（完整断言写在测试文件中：检查 `NeedMessage` / `Decision` / `Proto` 行不存在。）

- [x] **Step 2: Run — expect FAIL**

- [x] **Step 3: Implement**

`need_delete.py`：

```python
def delete_need(db: Session, need_id: str) -> None:
    need = db.get(Need, need_id)
    if need is None:
        raise NeedNotFound
    threads = db.scalars(select(Thread).where(Thread.need_id == need_id)).all()
    for thread in threads:
        thread.need_id = None
        thread.status = ThreadStatus.open
        thread.updated_at = datetime.now(timezone.utc)
    db.delete(need)
    db.commit()
```

说明：显式解绑并复位 `open` 再删 need（与 FK SET NULL 一致，且保证可再挂载）。`threads.py` 删除：

```python
@router.delete("/{thread_id}", status_code=204)
def delete_thread(thread_id: uuid.UUID, db: Session = Depends(get_db)) -> None:
    thread = _get_thread(db, thread_id)
    if thread.need_id:
        raise HTTPException(status_code=409, detail="THREAD_ATTACHED")
    db.delete(thread)
    db.commit()
```

- [x] **Step 4: Run — expect PASS** + stub 全量相关回归无新增失败

- [x] **Step 5: Stop for human Pass**

建议 commit：`feat(api): hard-delete needs and unattached threads`

**Do not commit until Pass.**

---

### Task NP.3: GET library-refs

**Files:**
- Create: `api/app/schemas/need_library_refs.py`
- Create: `api/app/services/need_library_refs.py`
- Modify: `api/app/api/v1/needs.py`
- Modify: `api/tests/test_need_pool_closure.py`

**Interfaces:**
- Produces: `GET /needs/{need_id}/library-refs` → `{ items: LibraryRefOut[], total: int }`
- `LibraryRefOut = { library_item_id: UUID, title: str, biz_name: Optional[str], chunk_count: int }`

- [x] **Step 1: Write failing tests**

覆盖：注入 chunk 后挂载 → refs 含该条目；非 `source=chunk_ids` 日志不计；chunk/item 已删则跳过；无线程 → 空列表；未知 need → 404。

- [x] **Step 2: Run — expect FAIL**

- [x] **Step 3: Implement**

```python
CHUNK_INJECT_PREFIX = "source=chunk_ids"

def list_library_refs(db: Session, need_id: str) -> list[LibraryRefOut]:
    if db.get(Need, need_id) is None:
        raise NeedNotFound
    thread = db.scalar(select(Thread).where(Thread.need_id == need_id).limit(1))
    if thread is None:
        return []
    logs = db.scalars(
        select(RetrievalLog).where(
            RetrievalLog.thread_id == str(thread.id),
            RetrievalLog.effective_corpus_desc.startswith(CHUNK_INJECT_PREFIX),
        )
    ).all()
    # collect hit_ids → LibraryChunk → group by library_item_id → LibraryItem
    # skip missing chunks/items; chunk_count = distinct chunks per item
```

路由注册在 `needs.py`，注意路径顺序：`/{need_id}/library-refs` 在 `/{need_id}` GET 旁即可。

- [x] **Step 4: Run — expect PASS**

- [x] **Step 5: Stop for human Pass**

建议 commit：`feat(api): list need library refs from retrieval logs`

**Do not commit until Pass.**

---

### Task NP.4: FE MakeList 接 API + mock 合并

**Files:**
- Modify: `web/src/lib/needs/client.ts`、`types.ts`、`index.ts`
- Create: `web/src/lib/needs/make-list-rows.ts`、`make-list-rows.test.ts`
- Modify: `web/src/components/need-workspace/make-list.tsx`

**Interfaces:**
- Produces:
  - `listNeeds(archived?: boolean): Promise<{ items: NeedApi[]; total: number }>`
  - `type MakeListRow = { id: string; name: string; stageLabel: string; nextLabel: string; archived: boolean; sourceTitle: string | null; updatedAt: string; deletable: boolean; demo: boolean }`
  - `mergeMakeListRows(apiItems: NeedApi[], mockNeeds: ...): MakeListRow[]` — mock 行 `demo=true`、`deletable=false`；同 id 以 API 为准

- [x] **Step 1: Write failing Vitest**（merge 去重、demo 标记、排序：API `updated_at` desc，mock 殿后或按 updated）

- [x] **Step 2: Run — expect FAIL**

- [x] **Step 3: Implement** client + merge + `MakeList` 客户端拉取；「＋新建需求」保持 `href="/think"`；行点进 `/make/{id}`；演示徽章「演示」

- [x] **Step 4: Run** `cd web && npx vitest run src/lib/needs/make-list-rows.test.ts && npx tsc --noEmit`

- [x] **Step 5: Stop for human Pass**

冒烟：挂载一条真实需求 → `/make` 出现 API 行；mock 行仍可见且标演示。  
建议 commit：`feat(web): wire need pool list to API with demo merge`

**Do not commit until Pass.**

---

### Task NP.5: FE 知识库引用面板

**Files:**
- Modify: `web/src/lib/needs/client.ts`、`types.ts`
- Create: `web/src/components/need-workspace/library-refs-panel.tsx`
- Modify: `web/src/components/need-workspace/api-need-workspace.tsx`（在默认/chat 或 decision 区域旁挂载；优先放在右侧产物栏或决策 Tab 上方）

**Interfaces:**
- `listNeedLibraryRefs(needId): Promise<{ items: NeedLibraryRef[]; total: number }>`
- `NeedLibraryRef = { library_item_id: string; title: string; biz_name: string | null; chunk_count: number }`

- [x] **Step 1: 无强制单测亦可；若有纯展示映射则 Vitest；否则以 tsc + 手工冒烟为准** — 至少导出类型无 `any`

- [x] **Step 2: Implement panel**

空态：「本需求未引用知识库」。有数据：列表 + `Link` 到 `/library`（若库页支持 `?item=` 则带上，否则仅进 `/library`；**以现有 library 路由为准，禁止臆造 query**——实现时先 grep `library` 路由参数）。`aria-label="引用的知识条目"`。

- [x] **Step 3: Wire into ApiNeedWorkspace**（load need 后并行拉 refs）

- [x] **Step 4: `npx tsc --noEmit` + 相关 vitest**

- [x] **Step 5: Stop for human Pass**

冒烟：Think 注入 chunk → 挂载 → 工作区见引用 → 可点进知识库。  
建议 commit：`feat(web): show need library refs in workspace`

**Do not commit until Pass.**

---

### Task NP.6: FE 删除需求 + 删除会话

**Files:**
- Modify: `web/src/lib/needs/client.ts`（`deleteNeed`）
- Modify: `web/src/lib/think/client.ts`（`deleteThread`）
- Modify: `web/src/components/need-workspace/make-list.tsx`
- Modify: `web/src/components/think/thread-rail.tsx`（或列表行菜单组件；若文件将超 500 行则拆 `thread-rail-item.tsx`）

**Interfaces:**
- `deleteNeed(id): Promise<void>` → `DELETE` 期望 204
- `deleteThread(id): Promise<void>` → 204；409 时抛带 code 的错误供 UI 提示

- [x] **Step 1: Implement API clients**

- [x] **Step 2: Need pool delete UI**

仅 `deletable` 行显示删除；`window.confirm` 或现有 Dialog：「删除后不可恢复，原型与文档将一并删除；来源会话会保留。」确认后调用并刷新列表。

- [x] **Step 3: Think delete UI**

未挂载可删；已挂载按钮禁用或点击后 toast「该会话已挂载需求，请先删除对应需求」（即使误调 API 也处理 409）。

- [x] **Step 4: `npx tsc --noEmit`；stub 后端冒烟四步（见规格 §6）**

- [x] **Step 5: Stop for human Pass**

建议 commit：`feat(web): delete needs and unattached think threads`

**Do not commit until Pass.**

---

### Task NP.7: Docs closeout

**Files:**
- Modify: `docs/superpowers/specs/2026-12-02-need-pool-closure-design.md`（状态 Accepted 已有；补实现计划链接）
- Modify: `docs/superpowers/plans/2026-12-02-need-pool-closure.md`（勾选完成）
- Modify: `docs/project-status-and-roadmap.md`（进度表增加「需求池闭环」行；后续计划中标注本切片）

- [x] **Step 1: Spec 增加实现计划链接**
- [x] **Step 2: 勾选 NP.1–NP.6**
- [x] **Step 3: 更新 project-status 总览**
- [x] **Step 4: Stop for Pass** — 建议 commit：`docs(need-pool): close need-pool closure plan`

---

## Spec coverage

| Spec | Task |
|------|------|
| §3.1 列表接 API / 阶段下一步 / mock 演示 | NP.1、NP.4 |
| §3.1 新建跳 think | NP.4 |
| §3.2 挂载链路保持 | 无改（冒烟验证） |
| §3.3 library-refs | NP.3、NP.5 |
| §3.4 删需求 / 删会话 | NP.2、NP.6 |
| §3.5 无迁移 | 全任务遵守 |
| §6 测试与冒烟 | 各 Task 步骤 |
| §8 文档 | NP.7 |

## Open items resolved in this plan

- 解绑后线程 `status` → **`open`**（可再挂载）
- 列表附带 `source_thread_id` / `source_thread_title`（避免 N+1）
- `CHUNK_INJECT_PREFIX` 锁定字符串前缀匹配
- `RetrievalLog` 悬挂：明确保留

## Placeholder scan

- 无 TBD / TODO。
- library 深链 query：实现时以仓库现有路由为准，计划已禁止臆造。
