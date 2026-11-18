# 聊需求 T3.b：Decision delta 卡（/think）

- **状态**：Accepted（2026-11-18）
- **日期**：2026-11-18
- **父规格**：[`2026-11-05-pm-ai-workbench-pipeline-design.md`](./2026-11-05-pm-ai-workbench-pipeline-design.md) §5.3 / §6.1
- **前置**：T1 Thread API、T2 ThinkAgent SSE、T3 attach-need（均已 Accepted / 已落地）
- **关联**：[`2026-11-17-think-t3-attach-need-design.md`](./2026-11-17-think-t3-attach-need-design.md)（挂新需求；本文件补 delta）
- **需求**：[`../../需求设计.md`](../../需求设计.md) §4.5.2 结论增量卡
- **波次**：Wave T；**本文件仅 T3.b（对话内启发式 delta）**
- **实现计划**：[`../plans/2026-11-18-think-t3b-decision-delta.md`](../plans/2026-11-18-think-t3b-decision-delta.md)

---

## 0. 波次位置

| 阶段 | 内容 | 本周期 |
|------|------|--------|
| T1–T3 | Thread / SSE / attach-need | 已完成 |
| **T3.b** | `/think` 已挂对话：启发式 Decision delta 卡 + 采纳/拒绝 | **是**（本文件） |
| T3.c / 后续 | 挂**已有**需求；Agent 结构化提案；`/make` NeedChat delta | 否 |
| T4 | retrieve 抽屉 | 否 |

---

## 1. 目标与非目标

### 1.1 目标

1. 已挂需求的 `/think` 对话：每轮用户发消息且 assistant 成功落库后，追加一条 `role=delta` 消息，并通过 SSE `proposal` 推给前端。
2. 卡上「全部收下 / 先不收」经**单一线程接口**原子写入 Decision + 更新该消息 `status`。
3. Agent 上下文不喂 delta；未挂对话行为与 T2 完全一致。

### 1.2 非目标

| 项 | 说明 |
|----|------|
| 挂到已有 Need（选择器） | T3.c / 后续 |
| Agent 结构化 `proposal` 输出 | 后续；本轮启发式 |
| `/make` NeedChat delta | 后续 |
| 改 ThinkAgent 正文 / `token` 契约 | 禁止破坏 T2 |
| 知识库 retrieve | T4 |

### 1.3 已拍板

| 项 | 决定 |
|----|------|
| 范围 | 只做 Decision delta；不做挂已有 |
| 表面 | `/think`（已挂 `need_id` 的对话） |
| 生成 | 启发式：从本轮用户句抽一条 `decided`（对齐 Mock） |
| 落库 | `thread_messages.role=delta`，content 为 JSON |
| 触发 | 已挂后**每轮**用户消息；assistant persist 成功后才出卡 |
| 采纳架构 | 路径 A：SSE 末尾 `proposal` + 单接口 accept/reject-delta |
| 未挂 | 无 `proposal`、无 delta 消息 |

---

## 2. 架构

```text
POST /threads/{id}/messages  (thread.need_id 已有)
  → SSE: meta → token* → done
  → 启发式(user_text) → INSERT ThreadMessage(role=delta, content=JSON)
  → SSE: event: proposal { message_id, decided, pending, status }

前端 delta 卡
  → POST .../messages/{mid}/accept-delta | reject-delta
       事务：Decision accept/reject + 消息 status 更新
```

| 单元 | 职责 |
|------|------|
| 启发式 helper | 用户句 → `{ decided, pending }` |
| `_think_event_stream` 扩展 | done 后条件插入 delta + yield `proposal` |
| `accept_delta_message` / `reject_delta_message` 服务 | 校验 + 写 Decision + 改消息 |
| think client + chat UI | 解析 `proposal`、渲染卡、调 accept/reject |

复用：现有 `app.services.decisions.accept_delta` / `reject_delta`。

---

## 3. 数据与枚举

### 3.1 `ThreadMessageRole`

增加 `delta`。列现为 `native_enum=False` 的字符串枚举：以 Python enum 扩展为主；若库侧有 CHECK 约束再补 Alembic，否则可不迁库。

### 3.2 delta content JSON

```json
{
  "decided": [{ "text": "验证码改成 4 位", "basis": "对话 · 刚刚" }],
  "pending": [],
  "status": "proposed"
}
```

| 字段 | 说明 |
|------|------|
| `decided` | 建议写入正式结论的条目（本轮启发式通常 1 条） |
| `pending` | 建议进 pending 的条目（本轮可恒 `[]`） |
| `status` | `proposed` \| `accepted` \| `rejected` |

### 3.3 启发式（对齐 Mock）

对用户原文：去中英文标点与空白折叠 → `trim` → 截断约 24 字；空则 `"（按你刚才的说法）"`。  
产出：`decided=[{ "text": core, "basis": "对话 · 刚刚" }]`，`pending=[]`。

### 3.4 Agent history

`_load_history`（及任何喂给 ThinkAgent 的路径）**只含** `user` / `assistant`；排除 `system` 与 `delta`。

---

## 4. SSE 契约（加法）

在 T2 `meta` / `token` / `done` / `error` 之上：

| event | 载荷 | 条件 |
|-------|------|------|
| `proposal` | `{ "message_id", "decided", "pending", "status": "proposed" }` | `thread.need_id` 非空，且本轮 assistant 已成功 persist |

顺序：`… → done → proposal`（`proposal` 在 `done` 之后）。  
失败（gateway error / EMPTY_REPLY / PERSIST_FAILED）：**不**发 `proposal`、不插 delta。

未挂 `need_id`：与 T2 字节级行为一致（无新事件）。

---

## 5. HTTP 契约（采纳 / 拒绝）

### 5.1 路由

```
POST /api/v1/threads/{thread_id}/messages/{message_id}/accept-delta
POST /api/v1/threads/{thread_id}/messages/{message_id}/reject-delta
```

Body：空对象 `{}` 即可（条目取自消息 JSON；不接受前端改写内容，避免篡改）。

### 5.2 成功

返回现有 `DecisionOut`（与 `POST /needs/{id}/decision/accept|reject` 同形）。

### 5.3 错误

| HTTP | detail | 条件 |
|------|--------|------|
| 404 | `THREAD_NOT_FOUND` / `MESSAGE_NOT_FOUND` | 未知 |
| 400 | `NOT_DELTA` | role ≠ delta 或 JSON 非法 |
| 400 | `NO_NEED` | thread 无 `need_id` 或无 Decision |
| 409 | `ALREADY_RESOLVED` | `status` 已是 accepted/rejected |
| 400 | `EMPTY_DELTA` | decided/pending（accept）或 items（reject）为空 |

### 5.4 写入语义（单事务）

**accept-delta**
1. 锁定消息：属该 thread、`role=delta`、`status=proposed`。
2. `accept_delta(db, need, decision, decided=payload.decided, pending=payload.pending)`（复用服务；注意其内部若自带 commit，本任务实现时改为与 route **同事务**——优先抽「不 commit」变体或临时对齐现有 decisions 服务风格，规格要求：**消息 status 与 Decision 同成败**）。
3. 更新消息 JSON `status=accepted`。
4. commit；返回 DecisionOut。

**reject-delta**  
同理调用 `reject_delta(..., items=decided+pending 规范化)`，消息 `status=rejected`。

> 实现注意：当前 `accept_delta`/`reject_delta` 内含 `db.commit()`。T3.b 实现时须保证与消息更新原子——可改为 flush-only + 路由 commit，或在本服务内一次 commit 前完成两处写入；计划中单列一步，避免半成功。

---

## 6. 前端

### 6.1 Client

- SSE：解析 `proposal`，追加本地 delta 消息视图。
- `acceptDeltaMessage(threadId, messageId)` / `rejectDeltaMessage(...)`。
- GET thread：`role=delta` 消息反序列化为卡（含已决状态）。

### 6.2 UI

- `chat-panel`（或抽 `DeltaCard`）：展示 decided/pending、「✓ 全部收下」「先不收」；已决后按钮消失并显示态文案（对齐 Mock NeedChat）。
- 仅 `status=proposed` 可点；失败 toast `ApiError.detail`。
- aside：可选刷新结论条数（最小：accept 成功后若已拉 Decision 则更新；可不拉全文）。

### 6.3 类型

- 扩展 `ThreadMessageRole` 含 `"delta"`；delta content 强类型，禁止 `any`。

---

## 7. 测试与验收

### 7.1 自动化

| # | 内容 |
|---|------|
| A1 | 已挂 thread 发消息 → SSE 含 `proposal`；GET 有 `role=delta` |
| A2 | 未挂 → 无 `proposal`、无 delta |
| A3 | accept-delta → Decision.decided 含该条；消息 `status=accepted` |
| A4 | reject-delta → Decision.rejected 含该条；消息 `status=rejected` |
| A5 | 二次操作 → `409 ALREADY_RESOLVED` |
| A6 | `_load_history`（或等价）不含 delta |
| W1 | SSE 解析 `proposal`；无 `any` |

### 7.2 手工

| # | 操作 | 期望 |
|---|------|------|
| M1 | 已挂对话再发一句 | 正文后出现 delta 卡 |
| M2 | ✓ 收下 | 卡态更新；`/make` 结论可见新条目 |
| M3 | 先不收 | 卡为已拒；结论 decided 不增该条 |

---

## 8. 实现微任务（人工门禁）

| 微任务 | 内容 |
|--------|------|
| T3.b.1 | `role=delta` + 启发式 + SSE `proposal` + A1/A2/A6 |
| T3.b.2 | accept/reject-delta 路由与原子写 + A3–A5 |
| T3.b.3 | web SSE/卡/接线；流水线注明 T3.b |

每项：实现 + 测试 → **停** → Pass → commit → 下一项。

---

## 9. 文档关系

- 流水线 Wave T：增加 T3.b spec/plan 链接；完成后勾选或旁注「delta ✅」。
- T3 attach-need 规格中「delta 另开」以本文件为准。

---

## 10. 开放决策

无。范围、表面、启发式、落库、触发、采纳单接口、SSE 加法均已确认。
