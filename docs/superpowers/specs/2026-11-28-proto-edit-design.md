# Proto-Edit：局部结构改（tree-patch）+ 单步 Undo

- **状态**：Accepted（2026-11-28）
- **日期**：2026-11-28
- **父规格 / 程序计划**：[`../plans/2026-11-28-phase1-follow-on.md`](../plans/2026-11-28-phase1-follow-on.md) **W1**  
- **差距专章**：[`2026-11-28-dsl-phase1-gap.md`](./2026-11-28-dsl-phase1-gap.md) §8.4  
- **路线图**：[`2026-11-26-proto-capability-roadmap-design.md`](./2026-11-26-proto-capability-roadmap-design.md)  
- **前置**：P.4 / P.4.b / Proto-Gen+（FrameTree）  
- **波次**：Proto-Edit；**本文件不含实现任务勾选表**  
- **实现计划**：[`../plans/2026-11-28-proto-edit.md`](../plans/2026-11-28-proto-edit.md)

---

## 0. 波次位置

| 阶段 | 内容 | 本周期 |
|------|------|--------|
| Proto-Gen+ | FrameTree · layoutIntent · 分层画布 | 已完成 |
| **Proto-Edit** | tree-patch · 单步 Undo · Dock 样式/结构 | **是（W1）** |
| Proto-Ix-min | 可运行交互最小集 | 否（W2） |
| P.5 / Ver | Doc+gaps / 钉版本 | 否（W3/W4） |

### 0.1 已拍板

| 项 | 决定 |
|----|------|
| API | 独立 `POST .../proto/tree-patch` + `POST .../proto/undo`；props 仍 `/proto/patch` |
| 粒度 | 子树替换 `{ targetNodeId, newSubtree, elementsDelta? }`；`newSubtree=null` 表示删除节点 |
| Undo | 文档字段 `previousSnapshot`；单步；undo 后清空，无 Redo |
| 快照刷新 | props patch 与 tree-patch **成功落库前**均刷新 previousSnapshot |
| Dock | 显式模式：样式 → `/patch`；结构 → `/tree-patch` |
| 架构 | `ProtoTreePatchAgent` + 服务端合并校验 |
| version | 不因 patch / tree-patch / undo 递增（与 P.4.b 一致） |

---

## 1. 目标与非目标

### 1.1 目标

1. `POST .../proto/tree-patch`：NL 局部重绘；Agent 产出子树替换；服务端按 Gen+ 白名单校验后合并持久化；prepend `document.changes[]`。  
2. `POST .../proto/undo`：恢复 `previousSnapshot`；无快照则明确错误。  
3. 现有 `/proto/patch`（props）成功时同样写入 `previousSnapshot`，保证 Undo 覆盖两类改稿。  
4. 画布 AI dock：**样式 | 结构** 模式；结构模式传 `focusNodeId`（及可选 element/page）；无 tree 时结构模式禁用。  
5. `status=final` → **403 `PROTO_FINAL`**（与 generate / patch 一致）。

### 1.2 非目标

| 项 | 说明 |
|----|------|
| 多步 Undo / Redo | → Proto-Ver 或后续 |
| 拖拽对齐吸附 / 图层树商业编辑器 | 不做 |
| DSL 面板、D2C、SSE patch | 不做 |
| 自动 intent 路由（同一框猜 props vs tree） | 不做（显式模式） |
| 跨页 / 共享规则确认流 | 不做 |
| RFC6902 ops 列表 / 整页强制 regenerate | 不做 |
| F03 多 proto / 共页 | 后置（follow-on H2） |

---

## 2. 架构

```text
Dock 样式模式
  → POST .../proto/patch          # 既有 props
  → 成功前写入 previousSnapshot
  → 200 { proto, change, assistant_text }

Dock 结构模式
  → POST .../proto/tree-patch
       { message, focusNodeId?, focusElementId?, pageId? }
  → ProtoTreePatchAgent (stub | live+validate ≤1)
  → 应用 targetNodeId / newSubtree / elementsDelta
  → 成功前写入 previousSnapshot；prepend changes[]
  → 200 { proto, change, assistant_text }

撤销
  → POST .../proto/undo
  → 若无 previousSnapshot → PROTO_UNDO_EMPTY
  → 当前 ← snapshot；previousSnapshot ← null
  → 可选 prepend change「撤销」
```

| 单元 | 职责 |
|------|------|
| `ProtoTreePatchAgent` | 结构化 tree patch 输出 |
| `proto_service.tree_patch` / `undo` | 编排、校验、快照、落库 |
| `nl_patch`（既有） | 增加 previousSnapshot 刷新 |
| router | 新两路由 + 错误码映射 |
| FE dock / canvas | 模式切换、focusNodeId、Undo 按钮 |
| prompts | `services/ai_engine/prompts/proto_tree_patch.yaml` |

出站一律 `AiGatewayAdapter`。

---

## 3. 数据模型

### 3.1 `previousSnapshot`

- 类型：与 `ProtoDocument` 同形的对象，**不得**再包含非空 `previousSnapshot`（写入时剥离）。  
- 生命周期：每次成功 props / tree-patch 覆盖为「改前」文档；undo 消费后置 `null`。  
- GET 响应可带该字段（FE 用其判断 Undo 是否可用）；体积可接受（单文档级）。

### 3.2 Agent 输出（tree-patch）

```text
{
  targetNodeId: string
  newSubtree: FrameNode | null
  elementsDelta?: {
    upsert?: Element[]
    removeIds?: string[]
  }
  change_text: string
  assistant_text: string
}
```

- `newSubtree=null`：从父节点 `children` 移除 `targetNodeId`（不可删页根且导致空页无 tree——校验拒绝）。  
- `newSubtree` 非 null：替换树中 id=`targetNodeId` 的节点为新子树（id 可保持或校验后采用 Agent id，实现锁定：**替换节点保留 targetNodeId 为根 id**，子树内部 id 须唯一）。  
- `elementsDelta`：先 `removeIds`，再 upsert；元素 `pageId` 必须合法。

### 3.3 应用门禁

1. proto 存在且 `explore`。  
2. 当前页（由 focus/pageId/默认页推断）`tree` 存在，否则 **`PROTO_NO_TREE`**。  
3. `targetNodeId` 在该页 tree 内。  
4. `newSubtree`（若有）类型白名单 = Gen+ `ALL_TYPES`；bind 同页。  
5. 应用后仍满足 Gen+ 层级特征 **不强制**（局部改可能暂时弱化骨架；可选警告，本波不因层级特征失败——避免无法删改）。  
6. 失败不写库、不刷新 snapshot。

---

## 4. API 契约

### 4.1 `POST /api/v1/needs/{need_id}/proto/tree-patch`

| 项 | 约定 |
|----|------|
| Body | `message`（必填）；`focusNodeId?`；`focusElementId?`；`pageId?`（camelCase） |
| 200 | `{ proto, change, assistant_text }`（形状对齐 NL patch） |
| 403 | `PROTO_FINAL` |
| 400 | `PROTO_NO_TREE` / `PROTO_TREE_INVALID` / 空 message 等 |
| 404 | `NEED_NOT_FOUND` / `PROTO_NOT_FOUND` |

### 4.2 `POST /api/v1/needs/{need_id}/proto/undo`

| 项 | 约定 |
|----|------|
| Body | `{}` 或空 |
| 200 | `{ proto, change?, assistant_text? }` |
| 400 | `PROTO_UNDO_EMPTY` |
| 403 | `PROTO_FINAL` |

### 4.3 既有 `/proto/patch`

成功路径增加 previousSnapshot 刷新；请求/响应字段不变。

---

## 5. 画布

1. Dock 增加模式：**样式**（默认）/ **结构**。  
2. 样式：现有 chips + `/patch`。  
3. 结构：chips 可改为「加区块 / 删焦点区块」等；提交 `/tree-patch`；body 带 `focusNodeId`（选中容器时）或由叶子推导最近容器（实现可选，规格要求：**至少支持显式 focusNodeId**）。  
4. 无 `pages[i].tree`：结构模式 disabled + 文案。  
5. Undo 控件：有 `previousSnapshot` 时可用。  
6. 成功后用返回 document 刷新，与 P.4.b 一致。

---

## 6. 错误、测试与验收

### 6.1 错误码

| 码 | HTTP | 何时 |
|----|------|------|
| `PROTO_FINAL` | 403 | 已定稿 |
| `PROTO_NO_TREE` | 400 | 结构改但无 tree |
| `PROTO_TREE_INVALID` | 400/422 | 子树/bind/目标校验失败（实现锁定一种，建议 422） |
| `PROTO_UNDO_EMPTY` | 400 | 无 previousSnapshot |
| 沿用 | — | `PATCH_*`、`NEED_NOT_FOUND` 等 |

### 6.2 测试

- pytest：stub tree-patch 改区块可观测；undo 恢复；二次 undo → `PROTO_UNDO_EMPTY`  
- props patch 后 undo 可回到 props 前  
- final / 无 tree 错误码  
- FE：`tsc`；模式切换与 Undo 冒烟  

### 6.3 验收

| ID | 标准 |
|----|------|
| E1 | 结构模式可替换/删除区块，画布可见 |
| E2 | Undo 一次回改前；再 Undo → `PROTO_UNDO_EMPTY` |
| E3 | 样式 props + 其 Undo 仍可用 |
| E4 | final → 403；无 tree → `PROTO_NO_TREE` |
| E5 | pytest 覆盖 tree-patch + undo + props 快照 |

---

## 7. 与现有文档关系

| 文档 | 关系 |
|------|------|
| follow-on W1 | 本文件为 W1 切片规格 |
| Gen+ | 白名单与 tree 渲染依赖；本波不改 generate |
| P.4.b | props 路径保留；仅加 snapshot |
| gap §8.4 | 拍板落盘 |

---

## 8. Spec self-review

| 检查 | 结果 |
|------|------|
| 无实现任务勾选表 | 通过 |
| 与 follow-on H2（一 Need 一 proto）一致 | 通过 |
| Undo 单步、无 Redo | 通过 |
| 独立路由、显式 Dock 模式 | 通过 |
| 错误码与验收可测 | 通过 |

---

## 9. 下一步

1. ~~审阅本文件 → Accepted~~（2026-11-28）  
2. ~~`writing-plans` → [`../plans/2026-11-28-proto-edit.md`](../plans/2026-11-28-proto-edit.md)~~  
3. Subagent-Driven + Pass 实现 W1  
4. W1 收口后开 W2 Ix-min 规格  
