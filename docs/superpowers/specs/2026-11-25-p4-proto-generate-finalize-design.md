# P.4：Proto generate + finalize（探索稿 → 定稿）

- **状态**：Accepted（2026-11-25）
- **日期**：2026-11-25
- **父规格**：[`2026-11-05-pm-ai-workbench-pipeline-design.md`](./2026-11-05-pm-ai-workbench-pipeline-design.md) §5.4 / §6.2 / §7
- **画布详规**：[`2026-11-05-proto-canvas-design.md`](./2026-11-05-proto-canvas-design.md)（DSL 与布局权威；本文件只定本波切片）
- **前置**：D.1 Need、D.2 Decision、D.3 NeedChat、T3 attach-need、AiGateway / ThinkAgent 出站模式
- **关联**：D.3 `proto` stub → 本波替换为真生成；**NL patch = P.4.b**（另规格）
- **波次**：Wave P；**本文件仅 P.4 generate + finalize + 画布读写**
- **实现计划**：[`../plans/2026-11-25-p4-proto-generate-finalize.md`](../plans/2026-11-25-p4-proto-generate-finalize.md)

---

## 0. 波次位置

| 阶段 | 内容 | 本周期 |
|------|------|--------|
| D.3 | NeedChat stub（含 `gen_proto` 占位） | 已完成 |
| **P.4** | Proto 持久化、generate、GET/PATCH、finalize、NeedChat 真卡、画布 API 接线 | **是** |
| **P.4.b** | NL `proto/patch` + Change 规范 + AI dock | 否（紧随其后） |
| P.5 | DocAgent（依赖 `proto_final`） | 否 |

---

## 1. 目标与非目标

### 1.1 目标

1. 表 `protos`：每 Need 至多一份 `ProtoDocument`（JSONB），`status=explore|final`。
2. `POST /needs/{id}/proto/generate`（**同步 JSON**）：要求已有 Decision；写入/覆盖探索稿；`Need.proto_ready=true`。
3. Stub gateway：返回**固定合法 fixture DSL**；live：经 `AiGatewayAdapter` + 结构校验（失败有限次 self-correct）。
4. NeedChat `gen_proto` 走同一编排，插入真 `role=proto` 卡（可「打开画布」）。
5. `GET` / `PATCH /needs/{id}/proto`：画布对 API Need **读写真 DSL**（整文档替换式 PATCH）。
6. `POST /needs/{id}/proto/finalize`：画布顶栏 + 工作区命令；置 `status=final` 与 `Need.proto_final=true`。

### 1.2 非目标

| 项 | 说明 |
|----|------|
| NL patch / `POST .../proto/patch` | P.4.b |
| 独立 `changes` 表、分支试稿 | 后续 |
| SSE 流式 generate | 否 |
| 已 final 后「回探索」或强行再生成 | 否（403） |
| DocAgent / Package / 元素拆表 | P.5+ / Approach B |
| 强制改造 Mock Need 闭环 | Mock 路径可保持；本波盯 API Need |

### 1.3 已拍板

| 项 | 决定 |
|----|------|
| 本波范围 | generate + finalize；patch 另开 |
| 触发 | 独立 generate API + NeedChat；同步 JSON（非 SSE） |
| Stub | 固定 fixture DSL |
| Finalize 入口 | 画布按钮 + 工作区命令 |
| 画布 | API Need 读写真 DSL + 手改 PATCH |
| 再生成 | 可覆盖 explore（version+1）；已 final → 403 `PROTO_FINAL` |
| 架构 | Approach A：整份 DSL JSONB |

---

## 2. 架构

```text
NeedChat gen_proto / POST .../proto/generate
  → 校验 Need + Decision
  → 若 proto.status=final → 403 PROTO_FINAL
  → ProtoAgent.generate (stub fixture | live+validate)
  → UPSERT protos (explore, version++)
  → Need.proto_ready=true
  → INSERT need_messages(role=proto, …)
  → 200 { proto, message? }

画布 / PATCH .../proto
  → 仅 explore；写 document；可选 append document.changes[]

定稿 / POST .../proto/finalize
  → status=final; Need.proto_final=true
  → 可选 need_messages 提示
```

| 单元 | 职责 |
|------|------|
| `Proto` 模型 + migration | 持久化 |
| `ProtoAgent` | stub/live 产出 `ProtoDocument` |
| `proto_service` | generate / get / patch_document / finalize 编排 |
| API router | generate / GET / PATCH / finalize |
| NeedChat 扩展 | `gen_proto` 真生成；`finalize_proto` 命令 |
| FE needs client + canvas | 拉稿、PATCH、定稿、proto 卡链 |

出站：一律 `AiGatewayAdapter`；prompts 在 `services/ai_engine/prompts/proto_generate.yaml`。

---

## 3. 数据模型

### 3.1 `protos`

| 列 | 类型 | 说明 |
|----|------|------|
| `id` | UUID PK | |
| `need_id` | String FK → needs UNIQUE | CASCADE 与现 Need 删除策略一致 |
| `status` | `explore` \| `final` | 与 document.status、Need flags 同步 |
| `version` | int | 首次 generate=1；每次成功覆盖 generate +1 |
| `document` | JSONB | 对齐 `web/src/lib/proto/types.ts` 的 `ProtoDocument` |
| `created_at` / `updated_at` | timestamptz | |

权威门禁仍用 Need：`proto_ready`、`proto_final`（`need_stage.next_action` 已依赖二者）。

### 3.2 `document` 约定

- 字段：`needId`（或 snake `need_id`——**实现锁定一种，前后端一致；推荐 API 响应用 camelCase 与现 TS 对齐，入库可存同一形状**）、`version`、`status`、`fidelity`、`viewport`、`pages`、`elements`、`changes`。
- 本波 PATCH：**整份 `document` 替换**（body `{ "document": { ... } }`），不做 JSON Patch。
- 已 final：禁止 PATCH（403 `PROTO_FINAL`）。

### 3.3 Fixture（stub）

- 一份合法多页/少页 DSL，结构通过与 live 相同的校验器。
- 可基于现有 `web/src/lib/proto/mock-doc.ts` 语义移植到 `api` 侧常量/JSON 文件（非从 web import）。

---

## 4. API 契约

前缀 `/api/v1`。鉴权与 P0 一致。

### 4.1 `POST /needs/{need_id}/proto/generate`

- **前置**：Need 存在；存在 Decision（`has_decision` 或 decision 行）；否则 **400** `NO_DECISION`。
- **已 final**：**403** `PROTO_FINAL`。
- **成功 200**：`{ "proto": ProtoOut, "message": NeedMessageOut | null }`  
  - 经 NeedChat 调用时 `message` 为新 proto 卡；纯 API 调用也应写入卡（产品一致）——**锁定：generate 始终插一条 proto 卡**。
- 副作用：`proto_ready=true`；`document.status=explore`；表 `status=explore`。

### 4.2 `GET /needs/{need_id}/proto`

- **200** `ProtoOut`；无行 → **404** `PROTO_NOT_FOUND`。

### 4.3 `PATCH /needs/{need_id}/proto`

- Body：`{ "document": ProtoDocument }`（校验后整存）。
- final → **403** `PROTO_FINAL`；无稿 → **404**。
- 不自动改 `version`（手改不升 generate 版本）；可 bump `updated_at`。

### 4.4 `POST /needs/{need_id}/proto/finalize`

- 无稿 → **404**；已 final → **200 幂等**（返回当前 proto）。
- 否则：`status=final`、`document.status=final`、`proto_final=true`；可选插 system/proto 文案「已定稿」。

### 4.5 `ProtoOut`（示意）

```json
{
  "need_id": "n_…",
  "status": "explore",
  "version": 1,
  "document": { },
  "created_at": "…",
  "updated_at": "…"
}
```

### 4.6 NeedChat 扩展

| 命令 | 行为 |
|------|------|
| `gen_proto`（及既有关键词） | 调用 generate 编排；**禁止**再写 D.3 stub 固定句 |
| `finalize_proto` + 关键词「定稿原型」 | 调用 finalize；快捷条增加「定稿原型」 |

Proto 卡：`role=proto`，`content` 可为人类可读摘要（页数/版本）或轻 JSON；`meta` 含 `{ "command": "gen_proto", "version": N }`；UI 提供链到 `/design/{needId}`。

---

## 5. ProtoAgent

```text
generate(need, decision) -> ProtoDocument
  stub: return FIXTURE (needId/version/status filled by service)
  live: messages from proto_generate.yaml + decision decided[]
        → gateway.chat → parse JSON → validate → retry ≤2 on schema fail
```

- 禁止在 Agent 内硬编码长 prompt。
- 不在本波接 library retrieve（可后续与 P.8 对齐）。

---

## 6. 前端

### 6.1 Client

`web/src/lib/needs`（或 `lib/proto`）：`generateProto` / `getProto` / `patchProto` / `finalizeProto`。

### 6.2 NeedChat（ApiNeedWorkspace）

- 生成成功：展示真卡 + 打开画布。
- 快捷条：保留「生成原型」；新增「定稿原型」。
- 失败：展示 API detail（如 `PROTO_FINAL`）。

### 6.3 画布 `/design/[id]`

- 识别 API Need（与 make 页分流一致）：`GET proto` 填充舞台。
- 属性变更提交：`PATCH` 整文档。
- 顶栏定稿 → `finalize`；final 后只读（禁 PATCH / 禁 AI dock）。
- AI dock NL：**禁用**，提示「自然语言改稿下一波（P.4.b）」。
- Mock id 路径可继续 Mock，互不强制。

---

## 7. 测试与微任务

### 7.1 Pytest（必做）

- 无 Decision → generate 400。
- Stub generate → 200、`proto_ready`、GET 成功、NeedChat 多一条 proto。
- 二次 generate → version+1，仍 explore。
- Finalize → `proto_final`；再 generate → 403。
- PATCH explore OK；PATCH final → 403。
- Finalize 幂等。

### 7.2 前端

- `tsc --noEmit`。
- 手工：挂 Need → 生成 → 画布可见 → 改属性刷新仍在 → 定稿 → 再生成失败。

### 7.3 微任务

| ID | 内容 |
|----|------|
| P.4.1 | 模型 + migration + Agent stub + generate/GET + pytest |
| P.4.2 | PATCH + finalize + NeedChat 真生成/定稿命令 |
| P.4.3 | 画布 API 读写 + 定稿按钮 + dock 禁用 |
| P.4.4 | 冒烟；pipeline 勾选；停 |

人工门禁：每微任务 Pass 后再下一项。

---

## 8. 验收标准

1. API Need 可 generate 出 explore 稿并在画布渲染。  
2. 手改经 PATCH 持久化。  
3. Finalize 后 `proto_final=true`，再 generate 被拒。  
4. NeedChat 不再出现 D.3「后续波次接入」proto stub 文案。  
5. Stub 模式无外网可测通。

---

## 9. 与 P.4.b / P.5 的接口

| 后续 | 如何接 |
|------|--------|
| P.4.b NL patch | 新增 `POST .../proto/patch`；启用 AI dock；可写 `document.changes` 或独立表 |
| P.5 Doc | 门禁读 `proto_final`；消费 `document` 为源头 |
