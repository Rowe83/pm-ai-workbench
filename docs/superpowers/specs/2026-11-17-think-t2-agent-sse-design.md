# 聊需求 T2：ThinkAgent solo + SSE

- **状态**：Accepted（2026-11-17）
- **日期**：2026-11-17
- **父规格**：[`2026-11-05-pm-ai-workbench-pipeline-design.md`](./2026-11-05-pm-ai-workbench-pipeline-design.md) §6.1 / §7
- **前置**：[`2026-11-13-think-t1-thread-api-design.md`](./2026-11-13-think-t1-thread-api-design.md)（已 Accepted）
- **需求**：[`../../pm-ai-workbench/pm-ai-workbench-requirements.md`](../../pm-ai-workbench/pm-ai-workbench-requirements.md) §5.1 聊需求 P0（仅 solo）
- **波次**：Wave T；**本文件仅 T2**
- **实现计划**：[`../plans/2026-11-17-think-t2-agent-sse.md`](../plans/2026-11-17-think-t2-agent-sse.md)

---

## 0. 波次位置

| 阶段 | 内容 | 本周期 |
|------|------|--------|
| T1 | Thread CRUD + `/think` 接真 API（占位 assistant） | 已完成 |
| **T2** | ThinkAgent solo + SSE 真回复 | **是** |
| T3 | Decision delta + attach-need | 否 |
| T4 | retrieve 抽屉注入 | 否 |

---

## 1. 目标与非目标

### 1.1 目标

1. `POST /api/v1/threads/{id}/messages` **一律**返回 `text/event-stream`，流式输出 assistant 正文（打字机）。
2. 全部模型出站经 **`AiGatewayAdapter`**；新增可测的 **`chat_stream`**（stub 伪流 + live OpenAI 兼容 `stream=true`）。
3. 引入 **`ThinkAgent`**（solo）：组装 system/history/user → 调用 gateway stream → 产出全文。
4. 落库语义：**先持久化 user**；**流成功结束后**再持久化完整 assistant；失败/中断 **不写** assistant。
5. 标题：当线程标题仍为默认「新对话」时，用 **规则截断**用户首句改标题（不调模型）；LLM `name_thread` 列为后续。
6. `/think` 前端改为消费 SSE，删除对 T1 占位文案的依赖。

### 1.2 非目标

| 项 | 归属 |
|----|------|
| DecisionDelta / 结论卡 | T3 |
| attach-need / 生成需求 | T3 |
| 知识库 retrieve 注入 Prompt | T4 |
| LLM `name_thread` | 后续（规格预留；本周期用规则截断） |
| 多模型 / 辩论 / 专家团 | P0.5 |
| NeedChat（`/needs/{id}/messages`） | D.3 |

### 1.3 已拍板

| 项 | 决定 |
|----|------|
| API 形态 | **方案 1**：改写现有 `POST .../messages` 为 SSE；不保留 JSON 占位回复；不新增 `/stream` 旁路 |
| 落库 | **先 user，结束后再 assistant**；失败则库中仅有 user |
| 标题 | **暂时规则截断**；后续再上 LLM `name_thread` |
| 范围 | **仅**流式正文；无 Delta / attach / retrieve |
| 架构 | **路径 A**：Gateway `chat_stream` + ThinkAgent 薄封装 + 路由 SSE；禁止 Agent 直连厂商 |

---

## 2. 架构

```text
Browser (/think)
  POST /api/v1/threads/{id}/messages  { content }
       │
       ▼
  threads router
       ├─ validate / strip content（空 → 400 JSON EMPTY_CONTENT，不开流）
       ├─ INSERT user (+ 可选规则改 title)  COMMIT
       ├─ ThinkAgent.turn_stream(thread, history, user_text)
       │       └─ AiGatewayAdapter.chat_stream(messages)
       │              ├─ stub: 切块 yield
       │              └─ live: SSE from vendor → delta yield
       ├─ SSE: meta → token* → done | error
       └─ on success: INSERT assistant, touch updated_at, COMMIT
```

**模块边界**

| 单元 | 职责 | 不负责 |
|------|------|--------|
| `AiGatewayAdapter.chat_stream` | 唯一流式出站；统一 stub/live | 业务 Prompt、落库、HTTP SSE 封装 |
| `ThinkAgent` | 加载 prompt、组 messages、迭代 stream、返回全文 | Decision / retrieve / HTTP |
| `threads.post_message` | 校验、落库时序、SSE 帧、标题规则 | 厂商协议细节 |
| `web/src/lib/think` | fetch + 解析 SSE、更新 UI | 自造第二套契约 |

---

## 3. Gateway：`chat_stream`

### 3.1 接口

```python
def chat_stream(
    self,
    messages: list[dict[str, str]],
    *,
    model: str | None = None,
    temperature: float = 0.2,
    max_tokens: int = 1024,
) -> Iterator[str]:
    """Yield text deltas. Raises AiGatewayError on hard failure."""
```

- 保留现有同步 `chat()`（其它模块 / ping 不受影响）。
- **stub**：基于末条 user 内容生成确定性回复（可与现 stub 文案风格一致，如前缀 `[stub:model]`），再按固定粒度（如 8～16 字符或按空白/标点）yield，便于 pytest 不断言网络。
- **live**：`POST {base_url}/v1/chat/completions`，`stream: true`；解析 `data:` JSON 的 `choices[].delta.content`；结束后正常 return；上游 4xx/5xx / 超时 → `AiGatewayError`。

### 3.2 错误

与现网关一致：`AiGatewayError(code, message)`。路由层映射为 SSE `error` 事件（见 §5），**不**在流中途再改成 JSON 响应体。

---

## 4. ThinkAgent + Prompt

### 4.1 位置

- 代码：`api/app/agents/think_agent.py`（或 `think.py`，与 `gateway.py` 同包）
- Prompt：**禁止**硬编码长 system 文案；外置  
  `services/ai_engine/prompts/think_solo_turn.yaml`（仓库根下；T2 创建目录与文件）

### 4.2 行为

```text
turn_stream(thread, prior_messages, user_text) -> Iterator[str]
  # 同时在迭代结束后可取得 full_text（实现可用累加器由调用方持有）
```

- `mode` 仅 solo；忽略其它 mode。
- messages 顺序：`system`（模板）+ 历史 `user`/`assistant`（不含 system 历史若无）+ 本轮 `user`。
- **不**注入 library chunks（T4）。
- **不**产出 DecisionDelta（T3）。

### 4.3 标题规则（非 LLM）

当 `thread.title == "新对话"`（或创建时的默认标题）时：

- 取本轮 user `content` strip 后截断至 **30** 个字符（按 Python 字符计）；若被截断可加 `…`。
- 在落 user 的**同一 commit** 中更新 `title`，再发 `meta`（`meta.title` 为提交后值）。
- 若标题已被用户/先前规则改过，**不再**覆盖。

---

## 5. HTTP / SSE 契约

### 5.1 请求

- `POST /api/v1/threads/{thread_id}/messages`
- Body：`{ "content": string }`（与 T1 `ThreadMessageCreate` 相同）
- 成功流式：`200` + `Content-Type: text/event-stream`
- 开流前错误仍用 JSON：
  - `404` `THREAD_NOT_FOUND`
  - `400` `EMPTY_CONTENT`
  - `422` 非法 UUID 等（与现有一致）

### 5.2 事件

每条 SSE 使用 `event:` + `data:`（JSON 一行）。

| event | data（字段） | 时机 |
|-------|----------------|------|
| `meta` | `thread_id`, `user_message_id`, `title` | user（及标题）已提交后、首个 token 前 |
| `token` | `delta`（string，非空增量） | 流式过程中可多条 |
| `done` | `assistant_message_id`, `content`（全文）, `title` | assistant 已落库后 |
| `error` | `code`, `message` | 生成失败；**此时无 assistant 行** |

约定：

- 同一响应内：至多一条 `meta`；零或多条 `token`；以恰好一条 `done` **或** 一条 `error` 结束（二者互斥）。
- 客户端应忽略未知 `event`。
- **废除** T1 占位文案 `（占位）AI 回复将在 ThinkAgent（T2）接入后流式生成。` 及 JSON `201 ThreadDetailOut` 作为本接口成功响应。

### 5.3 与 T1 的破坏性变更

| T1 | T2 |
|----|-----|
| `201` + 整线程 JSON | `200` + SSE |
| 立即写入 placeholder assistant | 仅成功结束后写真实 assistant |
| `postThreadMessage` → `apiFetch` JSON | 改为 stream reader |

pytest A2 与前端 client **必须**同步改写。

---

## 6. 前端

### 6.1 Client

- `web/src/lib/think/client.ts`：`postThreadMessage` 改为发起 fetch（`Accept: text/event-stream`），解析上述事件；可导出回调型 API，例如 `onMeta` / `onToken` / `onDone` / `onError`。
- 类型：为 SSE payload 增加明确 interface，**禁止 `any`**。

### 6.2 UI（`think-workspace` / `chat-panel`）

- 发送成功落 user 后（收到 `meta`）：本地追加 user 气泡（若尚未乐观展示）；清空输入。
- `token`：增量更新一条「进行中」assistant 气泡。
- `done`：用 `assistant_message_id` + 全文固化该气泡；刷新 rail（标题可能变）。
- `error`：toast；保留 user；去掉未完成的 assistant 气泡（或标失败，P0 选 **去掉**）。
- 「生成需求」仍 T3 toast，不变。

---

## 7. 测试与验收

### 7.1 自动化

| # | 内容 |
|---|------|
| G1 | stub `chat_stream` yield 多段且拼接 = 全文 |
| G2 | live 路径可 mock httpx stream（可选；至少 stub 覆盖） |
| A2' | POST messages：SSE 含 meta/token/done；结束后 GET thread 含 user+assistant；无占位文案 |
| A2e | 模拟 gateway 失败 → `error` 事件；GET 仅有 user |
| A5 | 空 content → 仍 400 `EMPTY_CONTENT`（非 SSE） |
| A6' | 前端 SSE 解析纯函数测（若抽出 parser）或 client 单测 |
| T | 默认标题线程发首消息后 title 被规则截断 |

### 7.2 手工

| # | 操作 | 期望 |
|---|------|------|
| M1 | stub 模式发一句 | 打字机效果；刷新后消息仍在 |
| M2 | 断网/错误网关 | toast；刷新仅 user |
| M3 | 新对话首句较长 | 列表标题变为截断文案 |
| M4 | live（若有 key） | 真模型流式；行为同 M1 |

---

## 8. 实现微任务（人工门禁）

| 微任务 | 内容 |
|--------|------|
| T2.1 | Gateway `chat_stream` + stub 测 + prompt 文件骨架 |
| T2.2 | ThinkAgent + `POST .../messages` SSE + pytest A2'/A2e/标题 |
| T2.3 | Web SSE client + `/think` 接线 + 解析测 |

每项：实现 + 测试 → **停** → 人审 Pass → 再 commit → 下一项。

---

## 9. 与其它文档关系

- 修订流水线计划 Wave T：T2 勾选说明指向本规格与实现计划。
- T1 规格中「占位 assistant」对 **发送接口** 的描述以本文件为准作废；T1 的 CRUD/PATCH/列表契约不变。
- 父规格 §7「POST messages = SSE」由本文件落地。

---

## 10. 开放决策

无。API 形态、落库、标题、范围、架构路径均已确认。
