# P.4.b：Proto NL patch（自然语言改 props + AI dock）

- **状态**：Accepted（2026-11-25）
- **日期**：2026-11-25
- **父规格**：[`2026-11-05-pm-ai-workbench-pipeline-design.md`](./2026-11-05-pm-ai-workbench-pipeline-design.md) §5.4 / §7
- **画布详规**：[`2026-11-05-proto-canvas-design.md`](./2026-11-05-proto-canvas-design.md) §7（AI 改元素；本文件定本波切片）
- **前置**：P.4 generate / GET / 手改 PATCH / finalize / 画布 API 接线
- **关联**：P.4 AI dock 禁用文案由本波移除；P.5 Doc 仍只读 `proto_final` + document
- **波次**：Wave P；**本文件仅 NL `proto/patch` + Change 写入 + 启用 AI dock**
- **实现计划**：[`../plans/2026-11-25-p4b-proto-nl-patch.md`](../plans/2026-11-25-p4b-proto-nl-patch.md)

---

## 0. 波次位置

| 阶段 | 内容 | 本周期 |
|------|------|--------|
| P.4 | generate / PATCH 手改 / finalize / 画布读写 | 已完成 |
| **P.4.b** | NL `POST .../proto/patch` + `document.changes` + AI dock | 已完成 |
| P.5 | DocAgent | 否 |

---

## 1. 目标与非目标

### 1.1 目标

1. `POST /api/v1/needs/{id}/proto/patch`（**同步 JSON**）：按用户自然语言（及可选焦点元素）生成 **props 级** 变更。
2. **服务端合并并持久化**：校验白名单 props → 浅合并进已有 elements → 头部追加 `document.changes[]`（`source: "ai"`）→ 写回 JSONB。
3. 响应：`{ proto, change, assistant_text }`（`proto` 形状与 P.4 `ProtoOut` 一致）。
4. Stub：固定合法 `props_patch`；live：经 `AiGatewayAdapter` + `services/ai_engine/prompts/proto_patch.yaml`，结构校验失败 **≤1 次** self-correct。
5. 画布 API 模式：**启用** AI dock + chip；提交走上述 API；用返回 document 刷新舞台。
6. `status=final` → **403 `PROTO_FINAL`**（与 P.4 手改 / generate 门禁一致）。

### 1.2 非目标

| 项 | 说明 |
|----|------|
| `tree_patch` / 增删元素 / 改 role、pageId | 否 |
| branch / 试稿叠加 | 否 |
| 「回探索」或 final 后开修订 | 否（本波只拒绝） |
| NeedChat 插入 patch 相关消息卡 | 否 |
| SSE / 流式 patch | 否 |
| 独立 `proto_changes` 表 | 否（用 `document.changes[]`） |
| 强制改造 Mock 画布 AI 路径 | Mock 可继续本地 `interpretAiPatch` |

### 1.3 已拍板

| 项 | 决定 |
|----|------|
| 范围 | 详规 §7 薄切片：props only + dock/chip |
| final | 403 `PROTO_FINAL` |
| Change 落点 | `document.changes[]` |
| 落库方式 | 服务端合并持久化（一次请求） |
| 架构 | Approach A：`ProtoPatchAgent` + 结构化 JSON |
| 请求字段风格 | **camelCase**（`focusElementId` / `pageId`），与 document 一致 |
| `version` | **不递增**（与手改 PATCH 一致；仅 generate 升版本） |

---

## 2. 架构

```text
画布 AI dock / chip
  → POST /needs/{id}/proto/patch
       { message, focusElementId?, pageId? }
  → 校验 Need + Proto；final → 403 PROTO_FINAL
  → ProtoPatchAgent.patch (stub | live+validate ≤1 retry)
  → 合并 props_patch（仅已存在 element_id + 白名单键）
  → prepend document.changes[]
  → UPSERT document（version 不变）
  → 200 { proto, change, assistant_text }
```

| 单元 | 职责 |
|------|------|
| `ProtoPatchAgent` | stub/live 产出 `props_patch` + 文案 |
| `proto_service.nl_patch`（名可微调） | 编排、合并、持久化 |
| `POST .../proto/patch` 路由 | 错误码映射 |
| FE `patchProtoNl` + canvas / AiDock | 启用 NL、刷新文档 |

出站：一律 `AiGatewayAdapter`；禁止散落厂商 SDK。

---

## 3. API 契约

### 3.1 Request

```text
POST /api/v1/needs/{need_id}/proto/patch
Content-Type: application/json

{
  "message": string,              # 必填，trim 后非空
  "focusElementId": string | null,
  "pageId": string | null
}
```

### 3.2 Response 200

```text
{
  "proto": ProtoOut,              # 同 P.4 GET/PATCH 出参中的 proto 封装或整份 ProtoOut
  "change": {
    "id": string,
    "text": string,
    "kind": string,               # 如 视觉 | 交互 | 功能 | 其它
    "scope": string,              # 如「登录页 · 登录按钮」
    "source": "ai",
    "at": string,
    "by": "AI"
  },
  "assistant_text": string
}
```

实现锁定：`proto` 字段与现有 `ProtoOut`（`need_id/status/version/document/created_at/updated_at`）一致，便于 FE 复用 `normalizeApiProtoDocument`。

### 3.3 错误码

| detail | HTTP | 场景 |
|--------|------|------|
| `NEED_NOT_FOUND` | 404 | Need 不存在 |
| `PROTO_NOT_FOUND` | 404 | 尚无原型 |
| `PROTO_FINAL` | 403 | 已定稿 |
| `PATCH_EMPTY` | 400 | 无有效 props 变更（空 patch / 全被过滤） |
| `PATCH_INVALID` | 400 | 模型输出校验失败（含重试后） |
| `PATCH_MESSAGE_REQUIRED` | 400 | message 空 |

---

## 4. Agent 与合并规则

### 4.1 模型输出（live）

```text
{
  "props_patch": { "<elementId>": { "text"?: string, "color"?: ..., ... } },
  "change_text": string,
  "assistant_text": string
}
```

### 4.2 Stub

- 若有 `focusElementId` 且存在：对该元素设一处可观测变更（如 `text` 加后缀或设 `background`）。
- 否则：取 `pageId` 对应页（缺省第一页）的第一个元素做同样变更。
- 固定 `change_text` / `assistant_text`，保证 pytest 稳定。

### 4.3 合并

1. 仅接受 document 中已存在的 `element_id`；未知 id **静默忽略**。
2. props 白名单：`text | color | background | borderColor | radius | fontsize | height | disabled`；其它键丢弃。  
   别名归一：`border` / `border_color` → `borderColor`；`fontSize` → `fontsize`。
3. 浅合并：`element.props = { ...old, ...incoming }`。
4. **禁止**修改 `id` / `pageId` / `role` / `name` / `docClauseId` / `note`。
5. 若过滤后无任何 props 键写入 → `PATCH_EMPTY`。
6. Change 插入 `document.changes` **数组头部**；`source` 固定 `"ai"`。

---

## 5. 前端

1. API 画布：移除「自然语言改稿下一波（P.4.b）」禁用；`AiDock` 可提交。
2. 提交：`message` + 当前选中 `focusElementId`；**无选中则不发请求**（沿用现 dock「先选中」提示）。
3. 成功：`setDoc(normalize(...))`；dock 日志追加 `assistant_text`。
4. `final`：提交前本地拦截 + 服务端 403 双保险；toast「已定稿不可改」。
5. Mock 画布：保持本地 interpret，不强制接 API。

---

## 6. 测试与验收

### 6.1 自动化

- pytest：stub patch 成功（props + change.source=ai）；final → 403；空 message → 400；未知 element 导致 empty → 400（或仅改到有效 id 的路径）。
- 可选：FE 类型检查 `tsc --noEmit`。

### 6.2 人工冒烟

1. explore 画布选中元素 → chip「改成绿色」→ 舞台/属性可见 → 刷新仍在；变更记录 `source=ai`。
2. 定稿后 dock 提交 → 403 / toast。
3. proto 卡与 NeedChat 无新增 patch 卡。

---

## 7. 实现切片建议（供 writing-plans）

| 微任务 | 内容 |
|--------|------|
| P.4.b.1 | schemas + agent stub/live + service 合并 + route + pytest |
| P.4.b.2 | FE client + canvas/AiDock 启用 + 冒烟 |
| P.4.b.3 | pipeline / 本规格 Accepted + plan 勾选 |

人工 Pass gate：每微任务停；**Pass 前不 commit**。

---

## 8. Spec self-review

| 检查 | 结果 |
|------|------|
| 无 TBD / 模糊「后续再说」挡实现 | 通过；回探索明确非目标 |
| 与 P.4 final/手改门禁一致 | 通过（403 + version 不递增） |
| 与画布详规 §7 对齐 | 通过（props 切片；响应改为服务端持久化后的 proto，而非仅 props_patch） |
| 范围未膨胀 | 通过：无 tree/branch/NeedChat/SSE |
| 详规原「只返回 props_patch」 | **有意偏离**：已拍板服务端合并；响应仍可带 `change` 供 UI |

---

## 9. 与前后波接口

| 波次 | 如何接 |
|------|--------|
| P.4 | 复用 `protos.document`、手改 PATCH、finalize 门禁 |
| P.5 | 仍读 final document；NL 变更已在 DSL 内 |
| 更后 | tree_patch / 独立 changes 表 / 开修订 |
