# D.3：NeedChat 消息（需求工作区）

- **状态**：Accepted（2026-11-24）
- **日期**：2026-11-24
- **父规格**：[`2026-11-05-pm-ai-workbench-pipeline-design.md`](./2026-11-05-pm-ai-workbench-pipeline-design.md) §5.6 / §7
- **前置**：D.1 Need CRUD、D.2 Decision、T3 attach-need（均已落地）
- **关联**：T3.b Decision delta 仅在 `/think`；本文件不实现 `/make` delta
- **需求**：[`../../需求设计.md`](../../需求设计.md) 需求会话(NeedChat)
- **波次**：Wave D；**本文件仅 D.3**
- **实现计划**：[`../plans/2026-11-24-d3-needchat-messages.md`](../plans/2026-11-24-d3-needchat-messages.md)

---

## 0. 波次位置

| 阶段 | 内容 | 本周期 |
|------|------|--------|
| D.1–D.2 | Need CRUD / Decision 采纳 | 已完成 |
| **D.3** | NeedChat 持久消息 + 命令 stub + ApiNeedWorkspace 接线 | **是**（本文件） |
| P.4 / P.5 | ProtoAgent / DocAgent 真生成 | 否 |
| T3.c / 后续 | `/make` NeedChat delta；挂已有需求 | 否 |

---

## 1. 目标与非目标

### 1.1 目标

1. 真 Need 的 `/make/:id`（`ApiNeedWorkspace`）可发、可看持久消息。
2. 闲聊：落 `user` + 固定短 `assistant` 回执（不接 ThinkAgent SSE）。
3. 命令（快捷条或文本关键词）：落 `user` + `proto` / `doc` 占位卡；不跑真 Agent、不改 Need stage flags。
4. `attach-need` 新建 Need 成功时，后端同事务写入一条简短 `system` 开场。
5. 前端尽量复用 Mock 聊天壳样式；`proto`/`doc` 用轻量占位卡。

### 1.2 非目标

| 项 | 说明 |
|----|------|
| `delta` 卡（工作区） | 后续；本轮 API 不接受 `delta` role |
| ThinkAgent / 工作区 SSE 闲聊 | 否 |
| ProtoAgent / DocAgent / Package | P.4 / P.5 / P.6 |
| 改 `has_decision` / `proto_ready` / `doc_ready` 等 stage | 禁止假完成 |
| 独立 Command API / 异步队列 | Approach C；本轮不做 |
| 消息分页 | P0 全量列表即可 |
| 挂已有需求 / Inbox / Share | 其他任务 |
| Mock DeepTabs 全套 1:1 | 仅复用聊天壳与气泡 |

### 1.3 已拍板

| 项 | 决定 |
|----|------|
| 范围 | 消息底座 + 命令 stub（方案 2） |
| 闲聊回执 | 固定短 `assistant`（含可用命令提示） |
| 命令触发 | 快捷条 + 文本关键词 |
| 开场 | 简短 system；不拉 Think 结论摘要 |
| 占位 role | 专用 `proto` / `doc` |
| 开场写入点 | `attach_need_from_thread` 成功后同事务 |
| 架构 | Approach A：Need 内嵌 `need_messages` + 同步 POST 双写 |
| FE | 复用 Mock 聊天壳；API 映射；proto/doc 轻量卡 |

---

## 2. 架构

```text
attach-need
  → Need + Decision
  → INSERT need_messages(role=system, 开场文案)   # 同事务

GET  /needs/{id}/messages
  → 按 created_at ASC 全量

POST /needs/{id}/messages { content, client_command? }
  → 解析命令（client_command 优先，否则关键词）
  → INSERT user
  → INSERT assistant | proto | doc
  → 返回 { messages: [user, reply] }
```

| 单元 | 职责 |
|------|------|
| `NeedMessage` 模型 + migration | 表与 role 枚举 |
| `need_messages` 服务 | list / post（双写）+ 命令解析 |
| `attach_need_from_thread` 扩展 | 开场 system 一条 |
| API router | GET/POST `/needs/{id}/messages` |
| `lib/needs` client | list / post |
| `ApiNeedWorkspace` + 聊天壳 | 加载、发送、快捷条、占位卡渲染 |

与 Think `thread_messages` **解耦**：工作区会话不写入 Thread。

---

## 3. 数据模型

### 3.1 `need_messages`

| 列 | 类型 | 说明 |
|----|------|------|
| `id` | UUID PK | |
| `need_id` | FK → needs | CASCADE 删除随产品约定；P0 与现 Need 删除策略一致 |
| `role` | enum/str | `system` \| `user` \| `assistant` \| `proto` \| `doc` |
| `content` | text | 展示正文；proto/doc 本轮为纯文本占位说明 |
| `meta` | JSONB nullable | 如 `{ "command": "gen_proto" }` / `{ "command": "gen_doc" }` |
| `created_at` | timestamptz | 排序键 |

索引：`(need_id, created_at)`。

本轮**不**落地 `delta` role（pipeline §5.6 全量含 delta；实现可在注释中注明后续扩展）。

### 3.2 开场文案

```text
已从聊需求挂入 · {need.name}。可聊补充，或点下方命令。
```

仅新建挂入写一次；GET 不懒创建、不重复插入。

---

## 4. API 契约

前缀 `/api/v1`。鉴权与现网 P0 一致（dev-user）。

### 4.1 GET `/needs/{need_id}/messages`

**200**

```json
{
  "messages": [
    {
      "id": "uuid",
      "need_id": "n_…",
      "role": "system",
      "content": "…",
      "meta": null,
      "created_at": "ISO-8601"
    }
  ]
}
```

**404**：Need 不存在。

### 4.2 POST `/needs/{need_id}/messages`

**Body**

```json
{
  "content": "string",
  "client_command": "gen_proto" | "gen_doc" | null
}
```

- `content`：必填，非空（trim 后）；快捷条可传按钮文案（如「生成原型」）。
- `client_command`：可选；有合法值时**优先于**文本关键词解析。

**200**：`{ "messages": [user_msg, reply_msg] }`（本次新写入的两条，顺序固定）。

**404**：Need 不存在。  
**422**：`content` 空或 `client_command` 非法。

### 4.3 命令解析

1. `client_command` ∈ `{gen_proto, gen_doc}` → 采用该命令。  
2. 否则对 `content` trim 后做**子串**匹配（大小写不敏感）：  
   - `生成原型` / `改原型` / `出原型` → `gen_proto`  
   - `出文档` / `生成文档` → `gen_doc`  
3. 若两类关键词同时出现：以**先匹配到的规则顺序**为准（先检查 proto 关键词组，再 doc）；实现须单测固定该优先级。  
4. 都不命中 → 闲聊。

### 4.4 双写内容

| 路径 | 第二条 role | `content`（示意） | `meta` |
|------|-------------|-------------------|--------|
| 闲聊 | `assistant` | 已记下。可用命令：生成原型 / 出文档。 | `null` |
| `gen_proto` | `proto` | 已收到生成原型请求，后续波次接入。 | `{ "command": "gen_proto" }` |
| `gen_doc` | `doc` | 已收到出文档请求，后续波次接入。 | `{ "command": "gen_doc" }` |

第一条均为 `role=user`，`content` 为请求原文，`meta` 可为 `null` 或带解析出的 `command`（实现二选一，**推荐 user.meta 也带 command 便于审计**；单测断言 reply.meta 即可）。

禁止：调用 Proto/Doc Agent；更新 Need 的 stage / readiness 字段。

---

## 5. 前端

### 5.1 布局

`ApiNeedWorkspace`：

- 保留标题、结论只读区、右侧状态。
- 增加主聊天列：消息流 + 输入框 + 快捷条（「生成原型」「出文档」）。

不做 Mock DeepTabs 全套。

### 5.2 组件

- 复用 Mock 聊天**列表壳与气泡样式**（居中 system、user「你」、assistant「助手」）；抽取时去掉对 `mockDb` 的硬依赖。
- API → 视图映射：

| API `role` | UI |
|------------|-----|
| `system` | 居中灰字 |
| `user` | 用户气泡 |
| `assistant` | 助手气泡 |
| `proto` / `doc` | 轻量占位卡：标题（原型/文档）+ `content` 文案；**不**渲染 Mock 假页面缩略图 /「打开画布」等真链 |

- Client：`listNeedMessages` / `postNeedMessage`（`web/src/lib/needs/`）。
- 快捷条：POST 带 `client_command` + 对应中文 `content`。
- 成功：用响应两条 append，或整表 refetch（推荐 append + 可选 refetch 纠偏）。
- 失败：行内或 toast 错误；不丢输入草稿（可选）。

---

## 6. 测试

### 6.1 Pytest（必做）

- attach-need 后 GET messages：恰有 1 条 `system` 开场，文案含 need 名。
- 闲聊 POST：返回 2 条；库中 `user` + `assistant`；Need stage 字段不变。
- `client_command=gen_proto` / `gen_doc`：第二条为对应 role + meta.command。
- 关键词「生成原型」「出文档」等同效果。
- 未知 need_id → 404。
- 空 content → 422。

### 6.2 前端

- 手工冒烟：挂 Need → `/make/:id` 见开场 → 闲聊 → 点命令见占位卡。
- 可选：role 映射单元/组件测。

---

## 7. 建议微任务

| ID | 内容 |
|----|------|
| D.3.1 | 模型 + migration + GET/POST + 解析 + attach 开场 + pytest |
| D.3.2 | FE client + ApiNeedWorkspace 聊天壳 + 快捷条 |
| D.3.3 | 冒烟；pipeline 勾选 D.3；停等人审 |

人工门禁：每微任务完成后停止，等人审通过再下一项。

---

## 8. 验收标准

1. 经 attach-need 创建的 Need，打开工作区可见持久开场 `system`。  
2. 可发送闲聊并看到固定助手回执；刷新后消息仍在。  
3. 快捷条与关键词均可产生 `proto`/`doc` 占位；Need 阶段字段未被 stub 改写。  
4. 无 Think SSE、无真原型/文档产物。

---

## 9. 与后续波次的接口

| 后续 | 如何接 |
|------|--------|
| P.4 Proto | 将 `proto` stub 替换为真生成；可保留同 role，丰富 `meta` / content JSON |
| P.5 Doc | 同上，`doc` role |
| NeedChat delta | 新增 `delta` role + 采纳 API；本轮表结构不阻挡 |
| 工作区 SSE | 新增流式端点；本轮同步 POST 可并存 |
