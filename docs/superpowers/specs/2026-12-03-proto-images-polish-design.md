# Batch 3：原型生成 · 预览图 · Preflight 打磨

- **状态**：Accepted（2026-12-03）
- **日期**：2026-12-03
- **父计划**：可用性打磨总览（Usability Polish Master）
- **实现计划**：[`../plans/2026-12-03-proto-images-polish.md`](../plans/2026-12-03-proto-images-polish.md)
- **前置**：Proto 生成/定稿/Preflight（W3）、DSL 画布已接线

---

## 0. 已拍板决策

| 议题 | 决定 |
|------|------|
| 生成页数 | 按主流程 **3–5 个 page**（`proto_generate.yaml` 约束）；超出时合并次要流程为单页备注 |
| 进度与取消 | 前端 **阶段进度条** +「取消」；`AbortController` 断开 SSE/ fetch；后端 **best-effort** 协作取消（`threading.Event` 或等价，不保证立刻停模型） |
| Preflight | **按需触发**：打开定稿区 / 点击「检查」/ 定稿前；**不再**每次 PATCH 后防抖全量重查（现 `useCanvasPreflight` 600ms debounce 依赖 `doc` 引用） |
| 画布预览图 | 每个 page 生成 **静态预览图**（PNG/WebP）存对象存储或 DB blob 引用；画布列表展示缩略图，非实时 DSL 重绘 |
| 出图网关 | `AiGatewayAdapter.generate_image`；配置 `PM_AI_IMAGE_BASE_URL` / `PM_AI_IMAGE_API_KEY` / `PM_AI_IMAGE_MODEL`；未配置 → **stub 占位图**（固定尺寸 SVG/PNG data URI 或服务端静态 asset） |
| 文件体量 | `canvas-workspace.tsx` 近 500 行 → 本切片 **必须拆分** Preflight/生成进度子组件 |

---

## 1. 目标与非目标

### 1.1 目标

1. 原型生成可控页数，主流程覆盖完整。
2. 长生成可感知进度并可取消，避免卡死。
3. Preflight 请求量下降，仅在用户关心时刷新。
4. 页面具备可复用的静态预览图，供列表与文档导出引用。
5. 出图经统一网关，本地可无 Key 开发。

### 1.2 非目标

- W4/W5/W6、OCR、飞书。
- PDF/Word 导出。
- 实时协作编辑、版本 diff 可视化深化。
- 多模型并行生成原型。
- hit-source 标签、文档决策追溯。

---

## 2. 现状（已核对）

| 能力 | 现状 | 证据 |
|------|------|------|
| 生成 API | `POST /needs/{id}/proto/generate` 同步/阻塞式返回 | `api/app/api/v1/protos.py` |
| 进度 UI | 前端局部 loading，无分阶段 | `canvas-workspace.tsx` |
| Preflight | PATCH 后 debounce 自动拉取 | `web/src/components/proto-canvas/use-canvas-preflight.ts` |
| 预览图 | 无；画布纯 DSL 渲染 | proto schema |
| 图像出站 | `AiGatewayAdapter` **无** `generate_image` | `api/app/agents/gateway.py` |
| 画布文件 | ~500 行 | `canvas-workspace.tsx` |

---

## 3. 设计

### 3.1 生成：3–5 页 + 阶段 SSE（可选增强）

**Prompt**（`services/ai_engine/prompts/proto_generate.yaml`）：

- 明确输出 `pages` 长度 3–5；按用户主流程命名 `pageId` / `title`。
- 禁止空洞占位页；次要流程可并入「其它」页。

**后端**（`api/app/services/proto_generate.py` 或 agent 层）：

- 分阶段写入 `need_messages` 或 SSE event：`stage` ∈ `planning` | `pages` | `clauses` | `preview_images` | `done`。
- 若保持单次 POST：响应 `meta.stages[]` 供前端模拟进度；**优先**新增 `POST .../proto/generate/stream`（SSE）与 doc stream 同模式，旧 POST 保留兼容。

**取消**：

- SSE：客户端断开 → worker 设置 `cancelled`；生成循环检查点退出，持久化 partial 或回滚（**拍板**：取消后不写 half-baked proto，保留上一份 draft）。
- 单元测试覆盖 `cancelled.set()` 后无新 `Proto` 行。

### 3.2 前端：进度 + 取消

- 新 hook `use-proto-generate.ts`：`AbortController`、阶段标签映射中文、错误重试。
- UI：`ProtoGenerateProgress`（进度条 + 取消按钮）；从 `canvas-workspace` 抽出。
- 取消后 toast「已取消」，画布恢复上一 `document`。

### 3.3 Preflight 按需

- `useCanvasPreflight`：移除 `useEffect` 对 `doc` 的全量 debounce；改为：
  - 初次进入画布（draft）拉一次；
  - `PreflightPanel`「重新检查」按钮；
  - 点击「定稿」前强制 `refresh()`。
- 可选：DSL PATCH 仅当变更字段 ∈ `PREFLIGHT_SENSITIVE_PATHS`（page/clause 结构）时提示「建议检查」（banner，不自动请求）。

### 3.4 预览图管线

**模型字段**（`protos` JSON 或子表）：

- 每 page：`preview_image_url` 或 `preview_image_key`（S3 兼容）；`preview_status`: `pending` | `ready` | `stub` | `failed`。

**生成时机**：

- 原型 generate 完成后异步队列（同进程 background task 即可）逐页调用 `generate_image`。
- Prompt 模板：`services/ai_engine/prompts/proto_page_preview.yaml`（文本描述来自 page title + 关键 clause 摘要）。

**网关**（`AiGatewayAdapter.generate_image(prompt, size) -> bytes|url`）：

- live：OpenAI 兼容 images API（`PM_AI_IMAGE_*`）。
- stub / 未配置：返回内置 placeholder 字节，标记 `preview_status=stub`。

**前端**：

- 页面侧栏 / 页面列表展示缩略图；加载失败显示占位图标。
- 拆分 `canvas-page-list.tsx` 从 workspace。

### 3.5 组件拆分

| 新文件 | 职责 |
|--------|------|
| `use-proto-generate.ts` | 生成/取消/SSE |
| `proto-generate-progress.tsx` | 进度 UI |
| `use-canvas-preflight.ts` | 按需刷新（改行为） |
| `canvas-page-list.tsx` | 页列表+缩略图 |
| `canvas-workspace.tsx` | 编排，<400 行 |

---

## 4. 错误处理

| 场景 | 处理 |
|------|------|
| 生成取消 | 409 或静默 204；前端恢复旧稿 |
| 图像失败 | 页级 `failed`，不阻断定稿 |
| Preflight 失败 | 维持 fail-closed 定稿禁用 |
| SSE 断线 | 自动重试一次；否则错误态 |

---

## 5. 测试

**后端**

- `test_proto_generate_pages_count`：stub 下 pages 3–5（或 schema 校验）。
- `test_generate_image_stub`：无 env 返回 placeholder。
- `test_proto_generate_cancel`：cancelled 不写 proto。
- preview 元数据序列化 roundtrip。

**前端**

- `deriveGenerateStages` / preflight 触发条件纯函数 vitest。
- `canvas-workspace` 行数 <500（lint 或人工）。

**冒烟**

生成 → 见进度 → 取消/完成 → 页缩略图可见 → 仅手动触发 Preflight → 定稿前检查通过。

---

## 6. 风险

- 异步预览与定稿竞态：定稿允许 `preview_status=pending`（文档导出轮询或占位图）。
- SSE 增加运维复杂度：保留非流式 POST 回退。
- 图像费用：stub 默认，生产配 env。