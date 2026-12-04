# Batch 4：需求文档 · 导出 Implementation Plan

> **For agentic workers:** Use superpowers:executing-plans. Checkbox steps.

**Goal:** 五章强制、流式用户气泡、react-markdown、md/html 导出、doc tab 三态、DocDraftCard 版本号。

**Architecture:** post-process 校验 + export 模板；共享 MarkdownView；依赖 Batch 3 preview URL。

**Tech Stack:** FastAPI · Jinja2（html 模板）· pytest · Next.js · react-markdown

**Spec:** [`../specs/2026-12-03-doc-export-polish-design.md`](../specs/2026-12-03-doc-export-polish-design.md)

## Global Constraints

- Prompt 仅 `doc_draft.yaml`
- Doc 生成仍经 `AiGatewayAdapter` / `DocAgent`
- 无 PDF/Word
- TS 无 `any`；Human Pass 每 Task

## File map

| Path | Responsibility |
|------|----------------|
| `services/ai_engine/prompts/doc_draft.yaml` | 五章强制 |
| `api/app/services/doc_structure.py` | `validate_doc_structure` |
| `api/app/services/doc_service.py` | version + warnings |
| `api/app/services/doc_export.py` | md/html 构建 |
| `api/app/templates/doc_export.html.j2` | 自包含 html |
| `api/app/api/v1/needs.py` 或 `doc.py` | `GET .../doc/export` |
| `api/tests/test_doc_structure.py` | 结构校验 |
| `api/tests/test_doc_export.py` | 导出 |
| `web/package.json` | `react-markdown`, `remark-gfm` |
| `web/src/components/common/markdown-view.tsx` | 共享渲染 |
| `web/src/components/need-workspace/doc-draft-card.tsx` | md + version |
| `web/src/components/need-workspace/doc-tab-workspace.tsx` | 三态+下载 |
| `web/src/components/need-workspace/api-need-workspace.tsx` | tab=doc 接线 |
| `web/src/components/need-workspace/use-doc-draft-stream.ts` | 用户气泡 |
| `web/src/lib/needs/client.ts` | `exportDoc(format)` |

## Locked constants

- Headings: `# 背景` · `# 目标` · `# 范围` · `# 页面与交互` · `# 验收要点`
- Meta: `draft_version` int ≥1
- Export query: `format=md|html`

---

### Task DE.1: 五章 prompt + 校验

**Files:** `doc_draft.yaml`, `doc_structure.py`, `doc_service.py`, tests

- [ ] 更新 YAML 字面五章
- [ ] 流式结束后 `validate_doc_structure`；写 `meta.structure_warnings`
- [ ] Pytest 缺章/齐全

### Task DE.2: draft_version + persist

**Files:** `doc_service.py`, `schemas`（若 NeedMessage meta 类型在前端）

- [ ] 每次 persist 递增 `draft_version`
- [ ] 列表/最新消息 API 暴露 meta
- [ ] Pytest 连续两次生成 version+1

### Task DE.3: export md/html

**Files:** `doc_export.py`, template, route, `test_doc_export.py`

- [ ] md attachment
- [ ] html jinja + inline CSS + proto preview 嵌入
- [ ] 404 DOC_NOT_FOUND

### Task DE.4: MarkdownView + DocDraftCard

**Files:** `markdown-view.tsx`, `doc-draft-card.tsx`, package.json

- [ ] 安装依赖；Vitest 基础渲染
- [ ] 卡片显示 `v{N}` + gaps + warnings 条

### Task DE.5: doc tab 三态 + 下载 + 流式气泡

**Files:** `doc-tab-workspace.tsx`, `use-doc-draft-stream.ts`, `api-need-workspace.tsx`, `client.ts`

- [ ] Segmented 预览/HTML/源码
- [ ] 下载按钮调 export API
- [ ] 出文档时 user 气泡文案
- [ ] `npx tsc --noEmit`

---

## Spec coverage

| Spec § | Task |
|--------|------|
| §3.1 五章 | DE.1 |
| §3.2 气泡 | DE.5 |
| §3.3 markdown | DE.4 |
| §3.4 export | DE.3 |
| §3.5 tab 三态 | DE.5 |
| §3.6 版本 | DE.2、DE.4 |

## Dependencies

- Batch 3 预览图 URL：html 导出可先做 stub 图，预览 ready 后增强（Task DE.3 断言占位即可）。

## Placeholder scan

- 无 PDF/Word/决策追溯 UI。