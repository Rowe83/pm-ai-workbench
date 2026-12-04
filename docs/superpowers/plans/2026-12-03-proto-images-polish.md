# Batch 3：原型生成 · 预览图 · Preflight Implementation Plan

> **For agentic workers:** Use superpowers:executing-plans task-by-task. Checkbox tracking.

**Goal:** 3–5 页生成、阶段进度与取消、Preflight 按需、页面静态预览图、`generate_image` 网关。

**Architecture:** SSE 或分阶段 meta；background 预览任务；S3/本地存储；拆分 canvas 组件。

**Tech Stack:** FastAPI · AiGatewayAdapter · pytest · Next.js · Vitest

**Spec:** [`../specs/2026-12-03-proto-images-polish-design.md`](../specs/2026-12-03-proto-images-polish-design.md)

## Global Constraints

- 所有图像经 `AiGatewayAdapter.generate_image`（新增）
- Prompt：`proto_generate.yaml`、`proto_page_preview.yaml`
- 取消：不持久化半份 proto
- `canvas-workspace.tsx` 实施后不超 500 行
- Human Pass 每 Task 门禁

## File map

| Path | Responsibility |
|------|----------------|
| `api/app/agents/gateway.py` | `generate_image` + stub |
| `api/app/config.py` | `PM_AI_IMAGE_*` settings |
| `services/ai_engine/prompts/proto_generate.yaml` | 3–5 pages |
| `services/ai_engine/prompts/proto_page_preview.yaml` | 预览 prompt |
| `api/app/services/proto_preview_images.py` | 逐页出图 + 存储 |
| `api/app/services/proto_generate_stream.py` | SSE + cancel event |
| `api/app/api/v1/protos.py` | `POST .../generate/stream` |
| `api/app/schemas/proto.py` | page `preview_*` 字段 |
| `api/tests/test_proto_generate_stream.py` | 阶段/cancel |
| `api/tests/test_generate_image.py` | stub/live 分支 |
| `web/src/lib/needs/proto-generate-stream.ts` | SSE client + abort |
| `web/src/components/proto-canvas/use-proto-generate.ts` | 进度状态机 |
| `web/src/components/proto-canvas/proto-generate-progress.tsx` | UI |
| `web/src/components/proto-canvas/use-canvas-preflight.ts` | 按需 Preflight |
| `web/src/components/proto-canvas/canvas-page-list.tsx` | 缩略图列表 |
| `web/src/components/proto-canvas/canvas-workspace.tsx` | 瘦身编排 |
| `web/src/lib/proto/preflight-sensitive.ts` + test | 敏感 PATCH 提示 |

## Locked constants

- Stages: `planning` · `pages` · `clauses` · `preview_images` · `done`
- Env: `PM_AI_IMAGE_BASE_URL` · `PM_AI_IMAGE_API_KEY` · `PM_AI_IMAGE_MODEL`
- Preview default size: `1024x576`（16:9 缩略）

---

### Task PI.1: AiGatewayAdapter.generate_image

**Files:** `gateway.py`, `config.py`, `test_generate_image.py`

- [ ] Settings 读取 env；未配置 `mode=stub`
- [ ] stub 返回固定 PNG bytes；live POST images API
- [ ] Pytest stub 路径

### Task PI.2: proto_generate 3–5 页 + 流式可选

**Files:** `proto_generate.yaml`, `proto_generate_stream.py`, `protos.py`, tests

- [ ] YAML 约束页数；schema 校验 `len(pages)` ∈ [3,5]
- [ ] SSE endpoint + `cancelled` Event
- [ ] 取消不写 proto；完成写全量

### Task PI.3: 预览图后台任务

**Files:** `proto_page_preview.yaml`, `proto_preview_images.py`, `schemas/proto.py`

- [ ] generate 完成后 enqueue 每页 preview
- [ ] 写 `preview_image_key` + status
- [ ] 存储抽象复用现有 S3 或 local `api/storage/`

### Task PI.4: FE 进度/取消/缩略图

**Files:** proto-canvas 下新 hook/组件 + `proto-generate-stream.ts`

- [ ] AbortController 接线
- [ ] `ProtoGenerateProgress` 中文阶段
- [ ] `canvas-page-list` 展示 preview URL（经 API 代理 GET）

### Task PI.5: Preflight 按需 + workspace 拆分

**Files:** `use-canvas-preflight.ts`, `preflight-panel.tsx`, `canvas-workspace.tsx`

- [ ] 移除 doc debounce 自动 refresh
- [ ] 定稿前 `await refresh()`；按钮「重新检查」
- [ ] workspace <500 行；vitest 敏感路径（若有）

---

## Spec coverage

| Spec § | Task |
|--------|------|
| §3.1 页数/阶段/取消 | PI.2 |
| §3.2 FE 进度 | PI.4 |
| §3.3 Preflight | PI.5 |
| §3.4 预览图 | PI.1、PI.3、PI.4 |
| §3.5 拆分 | PI.4、PI.5 |

## Placeholder scan

- 无 PDF/Word/OCR。
- 旧 `POST generate` 保留至前端切流式后标记 deprecate（文档注明，不删）。