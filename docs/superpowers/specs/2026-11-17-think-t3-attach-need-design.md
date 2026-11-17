# 聊需求 T3：attach-need（挂新需求）

- **状态**：Accepted（2026-11-17）
- **日期**：2026-11-17
- **父规格**：[`2026-11-05-pm-ai-workbench-pipeline-design.md`](./2026-11-05-pm-ai-workbench-pipeline-design.md) §6.1 / §7
- **前置**：T1 Thread API、T2 ThinkAgent SSE（均已 Accepted）
- **需求**：[`../../pm-ai-workbench/pm-ai-workbench-requirements.md`](../../pm-ai-workbench/pm-ai-workbench-requirements.md) §5.1 聊需求 → 挂需求
- **波次**：Wave T；**本文件仅 T3（挂需求切片）**
- **实现计划**：[`../plans/2026-11-17-think-t3-attach-need.md`](../plans/2026-11-17-think-t3-attach-need.md)

---

## 0. 波次位置

| 阶段 | 内容 | 本周期 |
|------|------|--------|
| T1 | Thread CRUD + `/think` 接线 | 已完成 |
| T2 | ThinkAgent solo + SSE | 已完成 |
| **T3** | attach-need：从对话**新建** Need + Decision 初稿 | **是**（本文件） |
| T3.b / 后续 | 对话中 Decision delta 卡；挂**已有**需求 | 否 |
| T4 | retrieve 抽屉 | 否 |

Wave T 勾选「T3 attach-need + delta」在流水线计划中：本规格落地后勾选 **挂需求**；delta 另开规格前保持未完成或拆注。

---

## 1. 目标与非目标

### 1.1 目标

1. `POST /api/v1/threads/{id}/attach-need`：原子创建 Need、Decision 初稿、回写 `thread.need_id`。
2. `/think`「生成需求」去掉 T3 toast，走真 API，成功后跳转 `/make/{needId}?tab=decision`。
3. 门槛与已挂策略明确、可测。

### 1.2 非目标

| 项 | 说明 |
|----|------|
| 对话中 DecisionDelta / SSE `proposal` | 后续 |
| 挂到**已有** Need（选择器） | 后续 |
| 改 ThinkAgent / SSE 正文契约 | 不动 T2 |
| 知识库 retrieve | T4 |
| 前端 Mock `createNeedFromThread` 作为写源 | 禁止 |

### 1.3 已拍板

| 项 | 决定 |
|----|------|
| 范围 | **只做挂需求（新建）**，不做 delta 卡 |
| 生成门槛 | `picked.length >= 1`；否则 `400 NO_PICKED` |
| 已挂 | `409 ALREADY_ATTACHED`；UI 提示并链到已有 `/make/{need_id}` |
| Decision 初稿 | `decided` = `picked` 映射为 `[{ "text": ... }, ...]`；`pending`/`rejected` 空 |
| 架构 | 单接口事务（路径 A），禁止前端串调三接口 |

---

## 2. 架构

```text
/think 「生成需求」
  → POST /api/v1/threads/{id}/attach-need  { title? }
       ├─ 404 THREAD_NOT_FOUND
       ├─ 400 NO_PICKED          (picked 空)
       ├─ 409 ALREADY_ATTACHED   (thread.need_id 已有)
       └─ 事务成功 201
            Need + Decision + thread.need_id (+ status=done)
            + 可选 system 消息
  → router.push(/make/{need_id}?tab=decision)
```

| 单元 | 职责 |
|------|------|
| `attach_need` 服务函数（建议 `api/app/services/threads.py` 或 `attach_need.py`） | 校验 + 编排 Need/Decision/Thread |
| `POST .../attach-need` | HTTP 契约 |
| `web` think client + workspace | 对话框、错误提示、跳转 |

复用：`create_decision` / `sync_need_has_decision`（现有 `app.services.decisions`）；Need 创建字段对齐 `POST /needs`（`n_` + hex id、`owner_id` 默认等）。

---

## 3. API 契约

### 3.1 请求

- `POST /api/v1/threads/{thread_id}/attach-need`
- Body：

```json
{ "title": "可选；缺省用 thread.title（去尾部？/？）" }
```

Schema：`AttachNeedIn { title: Optional[str] = None }`

### 3.2 成功 201

```json
{
  "need_id": "n_…",
  "decision_id": "dc_…",
  "thread": { /* ThreadSummaryOut */ }
}
```

### 3.3 错误

| HTTP | detail | 条件 |
|------|--------|------|
| 404 | `THREAD_NOT_FOUND` | 未知 thread |
| 400 | `NO_PICKED` | `picked` 为空或非 list |
| 409 | `ALREADY_ATTACHED` | `thread.need_id` 非空 |
| 422 | 非法 UUID | 与现有一致 |

### 3.4 写入语义（同一 DB 事务）

1. 解析 `title`：`(body.title or thread.title).strip()`，去掉末尾 `?`/`？`，空则 `"未命名需求"`。
2. 创建 `Need`：`id=n_{hex}`，`name=title`，`has_decision=True`（因将有 decided），其余 stage 旗标默认 false。
3. `create_decision(..., thread_id=str(thread.id), decided=[{"text": p} for p in picked if p.strip()], ...)`。
4. `thread.need_id = need.id`（Need.id 为 str；Thread.need_id 列类型为 `String(64)` FK → needs.id，与模型一致）。
5. `thread.status = done`。
6. **建议**追加 `ThreadMessage`：`role=system`，`content=已挂到需求「{name}」`。
7. commit；返回上述 201 body。

不修改历史 user/assistant 消息；不清空 `picked`。

---

## 4. 前端

### 4.1 Client

- `attachNeed(threadId, { title? })` → 上述 201 类型；错误抛 `ApiError`。

### 4.2 UI（`think-workspace`）

- 「生成需求」：
  - 若 `need_id` 已有 → toast/说明 + Link 到 `/make/{need_id}`，不调 API。
  - 若 `picked.length === 0` → toast「先「＋收进」几个点，再生成需求」。
  - 否则打开对话框（标题默认可编辑）→ 确认 → `attachNeed` → 成功 toast → `router.push(/make/{need_id}?tab=decision)`。
- 去掉 `appToast.info("生成需求", "T3 接入后再开放")`。
- PickedBar / 顶栏按钮共用同一 `handleCreateNeed` 门闸。

### 4.3 侧栏

- 已挂后展示「已挂到需求」并可链到 `/make/...`（最小）；不做 delta 卡、不强制拉 Decision 全文（可后续）。

---

## 5. 测试与验收

### 5.1 自动化

| # | 内容 |
|---|------|
| A1 | picked 非空 → 201；GET thread 含 need_id、status=done；GET decision.decided 对应 picked |
| A2 | picked 空 → 400 `NO_PICKED` |
| A3 | 再调 → 409 `ALREADY_ATTACHED` |
| A4 | 未知 thread → 404 |
| W1 |（可选）client/类型无 `any`；门闸单测若抽纯函数 |

### 5.2 手工

| # | 操作 | 期望 |
|---|------|------|
| M1 | 无挑点点生成 | 提示先挑点 |
| M2 | 挑点后生成 | 进 `/make/...`；结论区可见挑点 |
| M3 | 同一对话再生成 | 不可新建；指向已有需求 |

---

## 6. 实现微任务（人工门禁）

| 微任务 | 内容 |
|--------|------|
| T3.1 | `attach-need` API + 服务函数 + pytest A1–A4 |
| T3.2 | web client + `/think` 对话框接线；流水线 Wave T 注明本规格 |

每项：实现 + 测试 → **停** → Pass → commit → 下一项。

---

## 7. 文档关系

- 流水线 Wave T：增加 T3 spec/plan 链接；挂需求完成后勾选说明可写「挂需求 ✅；delta 另规格」。
- T1/T2 中「生成需求 T3 toast」以本文件为准废止。

---

## 8. 开放决策

无。范围、门槛、已挂策略、单接口事务均已确认。
