# Proto-Gen+：结构化生成（FrameTree + 中台/H5）

- **状态**：Accepted（2026-11-26）
- **日期**：2026-11-26
- **父规格**：[`2026-11-05-pm-ai-workbench-pipeline-design.md`](./2026-11-05-pm-ai-workbench-pipeline-design.md) §5.4 / §6.2  
- **路线图**：[`2026-11-26-proto-capability-roadmap-design.md`](./2026-11-26-proto-capability-roadmap-design.md) §3  
- **画布详规**：[`2026-11-05-proto-canvas-design.md`](./2026-11-05-proto-canvas-design.md) §4.4 FrameTree  
- **前置**：P.4 generate/finalize、P.4.b NL props patch  
- **波次**：Proto-Gen+；**本文件不含实现任务勾选表**  
- **实现计划**：[`../plans/2026-11-26-proto-gen-plus.md`](../plans/2026-11-26-proto-gen-plus.md)  
- **实现进度**：Gen+.1–Gen+.3 已落地（待本波 Gen+.4 文档收尾终检 Pass）

---

## 0. 波次位置

| 阶段 | 内容 | 本周期 |
|------|------|--------|
| P.4 / P.4.b | 扁平 generate、props NL patch、finalize、画布读写 | 已完成 |
| **Proto-Gen+** | `pages[].tree`、layoutIntent、双 fixture、树渲染 | **是** |
| Proto-Edit | tree_patch / Undo / 区块级 NL | 否 |
| P.5 Doc | 定稿后出文档 | 暂缓（≥ Gen+） |

### 0.1 已拍板

| 项 | 决定 |
|----|------|
| 结构模型 | Approach A：`pages[].tree`（FrameNode）+ `elements[]` |
| 实现路径 | 同波增强现有 generate（不另开 structure 端点） |
| viewport | 文档级；随 `layoutIntent` 切换 |
| H5 viewport | `{ w: 375, h: 812 }` |
| admin viewport | `{ w: 960, h: 640 }`（画布可控尺寸，非 1280） |
| layoutIntent | 显式可选；默认 `h5` |
| FrameNode 白名单 | 最小容器 + 现有叶子 |
| 旧稿无 tree | 兼容只读扁平渲染；不自动合成/写回 |
| PATCH 校验 | 不强制补 tree（避免挡旧稿保存）；**generate 强制** |

---

## 1. 目标与非目标

### 1.1 目标

1. 增强现有 `POST .../proto/generate`：可选 `layoutIntent`（`h5` | `admin`，默认 `h5`）→ 写入 `document.layoutIntent` + 对应 `viewport` + 带层级的 `pages[].tree`。
2. 产出合法 FrameTree + `elements[]`（叶子经 `bindElementId` 关联）；禁止「无层级扁平原件」作为 generate 成功结果。
3. Stub：至少 **1 H5 + 1 admin** fixture；live：经 `AiGatewayAdapter` + 结构校验，失败有限次 self-correct。
4. 画布：有 `tree` 则分层渲染（H5 手机框 / admin 960×640 桌面框）；无 `tree` 旧稿走现扁平路径。
5. finalize、NL props patch、手改整文档 PATCH 行为保持可用。

### 1.2 非目标

| 项 | 说明 |
|----|------|
| tree_patch / Undo / 拖拽编辑器 | → Proto-Edit |
| DSL 面板、D2C、完整 Frame 类型表 | 本期不做 |
| 页级混 viewport、一次双布局产物 | 不做 |
| 旧稿自动合成/写回 tree | 不做 |
| SSE generate、P.5 Doc | 不做 |
| NeedChat 必须暴露 intent UI | 本波可选；默认可走 `h5` |

---

## 2. 架构

```text
POST /needs/{id}/proto/generate
  body?: { layoutIntent?: "h5" | "admin" }   # 默认 h5
  → 校验 Need + Decision；已 final → PROTO_FINAL
  → 非法 intent → PROTO_INTENT
  → ProtoAgent(stub fixture[intent] | live+prompt+validate)
  → document: layoutIntent, viewport, pages[].tree, elements
  → UPSERT explore（version+1）; Need.proto_ready=true
  → 可选 INSERT need_messages(role=proto)
  → 200 { proto, message? }

NeedChat gen_proto
  → 同编排；本波可不暴露 intent UI（默认 h5）

GET / PATCH / finalize / POST .../proto/patch
  → 契约不变；PATCH 仍整文档替换（可含 tree）
```

| 单元 | 职责 |
|------|------|
| `proto_fixture` | `h5` + `admin` 两套合法 stub document |
| `ProtoAgent` + prompt | 按 intent 生成；tree 门禁校验 + self-correct |
| `proto_service` / router | 解析 `layoutIntent`；编排不变 |
| FE `types` + normalize | `FrameNode`、`layoutIntent`；旧稿无 tree 容忍 |
| 画布舞台 | 有 tree → 树渲染；按 viewport 切换框；无 tree → 旧扁平 |

出站一律 `AiGatewayAdapter`；prompt 更新 `services/ai_engine/prompts/proto_generate.yaml`（或按 intent 拆模板，实现锁定一种）。

---

## 3. 数据模型

### 3.1 Document 增量（camelCase）

| 字段 | 约定 |
|------|------|
| `layoutIntent` | `h5` \| `admin`（generate 写入） |
| `viewport` | 见 §0.1 常量 |
| `pages[]` | 现有 `id` / `name` / `order` + **`tree?: FrameNode`** |
| `elements[]` | 形状不变；与 tree 叶子 `bindElementId` 对齐 |

`tree`：**新 generate 必填**；历史探索稿可缺省。

### 3.2 FrameNode（本波白名单）

```text
FrameNode
  id: string
  type: FrameNodeType
  children?: FrameNode[]
  bindElementId?: string
```

**容器**（可有 `children`，无 bind）：`stack` | `header` | `sidebar` | `main` | `section` | `footer`

**叶子**（可 `bindElementId`，一般无 children）：`title` | `subtitle` | `field` | `input` | `button` | `tip` | `text` | `spacer`

- 未知 `type` / 非法键：过滤或降级占位（与 props 未知键忽略一致）。
- 不引入 `table` / `drawer` / `tabs` / `card` / `nav_bar` 等业务块类型（占位用 `section` + 文案叶子即可）。

### 3.3 结构门禁（generate 写入前）

1. 至少 1 个 page；每 page 有非空 `tree`。
2. 每个 element 的 `pageId` ∈ `pages[].id`。
3. 若存在 `bindElementId`，必须指向**同一 page** 的 element。
4. **层级特征**：
   - `admin`：树内可识别 `header` + `sidebar` + `main`（三区骨架）。
   - `h5`：至少 2 个 `section`，**或** 1 个 `section` + `footer`（多区块纵向流）。
5. 失败：有限次 self-correct；仍失败 → **`PROTO_VALIDATE`**，不写坏库。

### 3.4 PATCH / 旧稿

- 手改 `PATCH`：**不**强制要求 `tree`（旧扁平稿仍可保存）。
- GET / 画布：无 `tree` → 现扁平渲染；有 `tree` → 树渲染。
- 不在读路径自动写回合成树。

---

## 4. API 契约增量

### 4.1 `POST /api/v1/needs/{id}/proto/generate`

| 项 | 约定 |
|----|------|
| Body | 可选 `{ "layoutIntent": "h5" \| "admin" }`；缺省 = `h5` |
| 成功 | 同 P.4：`{ proto, message? }`；`proto.document` 含 tree / layoutIntent / viewport |
| `403 PROTO_FINAL` | 已定稿 |
| `400 PROTO_INTENT` | intent 非法 |
| `422`/`400 PROTO_VALIDATE` | 校验耗尽（实现锁定一种 HTTP 状态，与现校验错误风格对齐） |

### 4.2 不变端点

`GET` / `PATCH` / `finalize` / `POST .../proto/patch`：请求响应形状不变；document 可多带 tree 字段。

---

## 5. 画布

1. 舞台尺寸跟 `document.viewport`（缺省按旧 375×812）。
2. `admin`：无手机刘海框，使用桌面矩形舞台（960×640）。
3. 有 `tree`：按节点类型分层布局（header 顶、sidebar 左、main 右、section 纵向堆等——实现用 Tailwind 表达，不引入新 CSS 体系）。
4. 选中：叶子 `bindElementId` → 选中对应 element（清单与 props 面板行为保持）。
5. 无 `tree`：保持现 PhoneStage 扁平列表行为。

---

## 6. 错误、测试与验收

### 6.1 错误码

| 码 | 何时 |
|----|------|
| `PROTO_FINAL` | 已定稿再 generate（沿用） |
| `PROTO_VALIDATE` | tree/层级/pageId/bind 失败且 self-correct 耗尽 |
| `PROTO_INTENT` | `layoutIntent` 非法 |
| 缺 Decision 等 | 沿用 P.4 |

探索稿成功覆盖仍 `version+1`；失败不落半截 document。

### 6.2 测试

- pytest：stub `h5` / `admin` 结构断言（viewport、层级特征、bind、pageId）。
- generate 带/不带 `layoutIntent`；非法 intent → `PROTO_INTENT`。
- 旧扁平 document GET 不炸；finalize + NL props 冒烟仍过。
- FE：有 tree 分层可见；admin 舞台约 960×640；无 tree 旧路径。

### 6.3 验收（路线图 A1–A5）

| ID | 标准 |
|----|------|
| A1 | stub 双 fixture：中台三区 / H5 多区块 |
| A2 | 合法 pageId + bind；失败不落库 |
| A3 | 画布分层；admin 用 960×640 框 |
| A4 | finalize + NL props 可用 |
| A5 | pytest 覆盖双 stub |

---

## 7. 与现有文档关系

| 文档 | 关系 |
|------|------|
| 路线图 §3 | 本文件落实 Gen+ 验收与字段 |
| 画布详规 §4.4 | 权威 FrameTree；本波白名单为子集 |
| P.4 / P.4.b | API 主形态不变；本波为增强 |
| Proto-Edit | 依赖本波 tree；本波不实现 tree_patch |

---

## 8. Spec self-review

| 检查 | 结果 |
|------|------|
| 无实现任务勾选表 / 无伪代码大段 | 通过 |
| admin 宽为 960×640（非 1280） | 通过 |
| 旧稿不强制升级 | 通过 |
| generate 强制 tree；PATCH 不强制 | 通过 |
| 与 D2C / DSL 面板 / Edit 边界清晰 | 通过 |
| 错误码与验收可测 | 通过 |

---

## 9. 下一步

1. ~~审阅本文件 → Accepted~~（2026-11-26）  
2. ~~`writing-plans` → [`../plans/2026-11-26-proto-gen-plus.md`](../plans/2026-11-26-proto-gen-plus.md)~~  
3. Gen+.1–Gen+.3 已按计划实现；Gen+.4 文档收尾本变更；终检 Pass 后可建议 commit `docs(proto): link Gen+ plan and closeout`；P.5 仍暂缓  
