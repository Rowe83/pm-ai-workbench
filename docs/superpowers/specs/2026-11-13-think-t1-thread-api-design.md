# 聊需求 T1：Thread 持久化 + `/think` 接真 API

- **状态**：Accepted（2026-11-16）
- **日期**：2026-11-13
- **父规格**：[`2026-11-05-pm-ai-workbench-pipeline-design.md`](./2026-11-05-pm-ai-workbench-pipeline-design.md)
- **需求**：[`../../pm-ai-workbench/pm-ai-workbench-requirements.md`](../../pm-ai-workbench/pm-ai-workbench-requirements.md) §5.1 聊需求 P0（仅 solo）
- **波次**：Wave T（聊需求 P0 完整 = T1–T4）；**本文件仅 T1**
- **实现计划**：[`../plans/2026-11-13-think-t1-thread-api.md`](../plans/2026-11-13-think-t1-thread-api.md)

---

## 0. 波次总览（上下文，非本周期实现）

| 阶段 | 内容 | 本周期 |
|------|------|--------|
| **T1** | Thread CRUD + 消息落库 + picked PATCH + `/think` 接真 API | **是** |
| T2 | ThinkAgent solo + SSE | 否 |
| T3 | Decision delta + attach-need（挂新/已有需求） | 否 |
| T4 | 抽屉来源 / retrieve 注入（P.8 子集） | 否 |

P0 **不做**多模型 / 辩论 / 专家团（P0.5）。

---

## 1. 目标与非目标

### 1.1 目标

1. 后端持久化 `threads` / `thread_messages`，API 可独立 pytest。
2. `/think` 列表、新建、打开会话、发用户消息、收进/清空挑点走真 API，不再依赖 Mock 写路径。
3. 为 T2（SSE Agent）与 T3（挂需求）留下稳定契约：消息角色、`picked`、`need_id`、`status`。

### 1.2 非目标

| 项 | 归属 |
|----|------|
| ThinkAgent / `AiGatewayAdapter.chat` / SSE | T2 |
| Decision delta 卡、attach-need | T3 |
| 知识库 retrieve 注入 | T4 / P.8 |
| NeedChat（`/needs/{id}/messages`） | D.3（需求工作区，另任务） |
| 辩论 / 多模型 / 专家团 | P0.5 |

### 1.3 已拍板

| 项 | 决定 |
|----|------|
| 回复策略 | **方案 A**：不调模型；发用户消息后可写一条占位 `assistant`（固定文案），或仅存 user（实现选「占位 assistant」便于 UI 不空） |
| picked | **T1 含** `PATCH /threads/{id}` 更新 `picked`（及可选 `title`） |
| mode | 仅创建/接受 `solo` |

---

## 2. 数据模型

### 2.1 `threads`

| 列 | 类型 | 说明 |
|----|------|------|
| `id` | UUID PK | |
| `title` | str | 默认「新对话」或首条用户句截断（T1 可用固定默认；首条自动改标题可 T1 末或 T2） |
| `mode` | enum | 仅 `solo` |
| `status` | enum | `open` \| `done`（`archived` 可预留，T1 列表可过滤掉） |
| `need_id` | str FK? → needs.id | T1 只存字段，不写 attach |
| `picked` | JSON array[str] | 已挑点 |
| `created_at` / `updated_at` | timestamptz | 列表按 `updated_at` desc |

### 2.2 `thread_messages`

| 列 | 类型 | 说明 |
|----|------|------|
| `id` | UUID PK | |
| `thread_id` | FK cascade | |
| `role` | enum | `system` \| `user` \| `assistant` |
| `content` | text | |
| `created_at` | timestamptz | |

索引：`(thread_id, created_at)`。

前端 Mock 的 `me`/`ai` 映射为 `user`/`assistant`。

### 2.3 种子（可选）

T1 可不 seed 历史对话；空列表时 UI 引导「新建对话」。若需演示，可 seed 1 条 solo + 2～3 条消息（与 Mock t1 弱对齐，非必须）。

---

## 3. API 契约

前缀 `/api/v1`。

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/threads` | 返回线程摘要列表（id, title, mode, status, need_id, picked_count 或 picked, updated_at） |
| POST | `/threads` | body 可选 `{ title? }` → 创建 solo / open |
| GET | `/threads/{id}` | 详情；**含** `messages[]`（P0 消息量小，免二次请求） |
| PATCH | `/threads/{id}` | 仅允许 `title?`、`picked?`（整表替换数组）；禁止改 mode/need_id/status（status/need 由 T3 写） |
| POST | `/threads/{id}/messages` | body `{ content: string }` → 插入 `user`；并插入占位 `assistant`（见下）；更新 thread.`updated_at`；返回两条消息或整线程 |

**占位 assistant 文案（固定）**：

```text
（占位）AI 回复将在 ThinkAgent（T2）接入后流式生成。
```

**错误**：`404 THREAD_NOT_FOUND`；`400 EMPTY_CONTENT`；PATCH 未知字段忽略或 422（与项目现有 schema 风格一致，推荐 Pydantic 只暴露允许字段）。

---

## 4. 前端接线

### 4.1 客户端

新增 `web/src/lib/think/client.ts`（或 `lib/threads/`）：`listThreads`、`createThread`、`getThread`、`patchThread`、`postMessage`；类型与后端 schema 对齐，**禁止 `any`**。

### 4.2 UI

改 `think-workspace` / `thread-rail` / `chat-panel` / `picked-bar`：

- 列表与当前会话：`GET` 真数据；新建：`POST /threads` 后 `router.push`
- 发送：`POST .../messages`，刷新消息区
- 收进 / 清空：`PATCH` 写 `picked`
- 抽屉（来源/相关）：T1 **可继续 Mock 或空态**，不调库（T4）
- 「生成需求」按钮：T1 **保持禁用或 toast「T3 接入」**，不走 Mock `createNeedFromThread`

时间分组（今天/更早）：前端按 `updated_at` 本地分组，与现 UI 一致。

### 4.3 Mock

`/think` 路径不再写 `mockDb.threads`；其它页面若仍依赖 Mock 线程做演示，可暂留 seed，但不作为 Think 写源。

---

## 5. 测试与验收

### 5.1 自动化

| # | 内容 |
|---|------|
| A1 | POST thread → GET list 可见 |
| A2 | POST message → GET thread 含 user + 占位 assistant；`updated_at` 前进 |
| A3 | PATCH picked 增删/清空 |
| A4 | 未知 thread → 404 |
| A5 | 空 content → 400 |
| A6 | 前端 map/client 单测（若有纯函数） |

### 5.2 手工

| # | 操作 | 期望 |
|---|------|------|
| M1 | `/think` 新建对话 | 列表出现，URL 为新 id |
| M2 | 发送一句话 | 出现 user + 占位 assistant；刷新仍在 |
| M3 | 收进两点、清空 | picked 持久；刷新仍在 |
| M4 | 生成需求 | 明确不可用/提示 T3（不误调 Mock 建 Need） |

---

## 6. 实现微任务（人工门禁，每次一项）

| 微任务 | 内容 |
|--------|------|
| T1.1 | 迁移 + models + schemas |
| T1.2 | threads API + pytest A1–A5 |
| T1.3 | web client + `/think` 接线（列表/新建/消息/picked）；停 · 人审 |

每项完成后：改动文件列表、说明、测试方法；**Pass 前不连做下一项、不擅自 commit（按仓库门禁）**。

---

## 7. 与 pipeline 的关系

- 对应原计划 **P.1** 的「Thread 持久化」切片；ThinkAgent SSE 仍属 P.1 后半 → **划入 T2**。
- D.3 NeedChat 不在本波次。
- 完成后更新 [`../plans/2026-11-05-pm-ai-workbench-p0-pipeline.md`](../plans/2026-11-05-pm-ai-workbench-p0-pipeline.md) 注明 Wave T / T1。

---

## 8. 开放决策

无。回复策略、picked、mode 均已确认。
