# Batch 4：需求文档 · 导出打磨

- **状态**：Accepted（2026-12-03）
- **日期**：2026-12-03
- **父计划**：可用性打磨总览（Usability Polish Master）
- **实现计划**：[`../plans/2026-12-03-doc-export-polish.md`](../plans/2026-12-03-doc-export-polish.md)
- **前置**：Doc SSE（`doc_stream.py`）、`DocDraftCard`、`doc_draft.yaml`、gaps 检出

---

## 0. 已拍板决策

| 议题 | 决定 |
|------|------|
| 章节结构 | **强制五章**（背景、目标、范围、页面与交互、验收要点）；生成与校验均按此结构 |
| 流式展示 | 生成过程在 **用户消息气泡** 侧展示进度/占位；助手轨或独立「文档生成中」条 |
| Markdown 渲染 | 聊天卡与工作区用 **react-markdown**（+ `remark-gfm`）；消毒：禁用 raw HTML |
| 导出格式 | **`.md` 下载** + **自包含 `.html`**（内联 CSS；原型预览图以 base64 或绝对 API URL 嵌入） |
| `make?tab=doc` | 三态：**富文本预览**（默认）/ **新标签打开 HTML** / **MD 源码** 只读 |
| DocDraftCard | 渲染 Markdown + 显示 **草稿版本号**（来自 `NeedMessage.meta.version` 或递增 `draft_seq`） |
| 非目标 | PDF/Word、飞书同步、文档内决策追溯时间线 |

---

## 1. 目标与非目标

### 1.1 目标

1. 文档结构统一五章，便于评审与导出。
2. 流式生成时用户感知清晰（气泡/进度，而非仅侧栏卡住）。
3. 工作区与卡片可读渲染 Markdown，非 `pre-wrap` 原文。
4. 一键导出交付物（md + 可分享的 html）。
5. 版本号可见，支持「再次生成」对比 mentally。

### 1.2 非目标

- W4/W5/W6 深交付包、合规审计。
- PDF/Word/OCR。
- 文档中嵌入完整决策 diff 追溯（仅沿用现有决策摘要输入）。
- hit-source 标签。

---

## 2. 现状（已核对）

| 能力 | 现状 | 证据 |
|------|------|------|
| Prompt 章节 | 「建议」五节，无强制校验 | `services/ai_engine/prompts/doc_draft.yaml` |
| 流式 | SSE `doc_stream.py`，前端 `useDocDraftStream` | `api/app/services/doc_stream.py` |
| 展示 | `DocDraftCard` / doc tab `whitespace-pre-wrap` | `doc-draft-card.tsx`、`project-status-and-roadmap.md` |
| 导出 | **无** md/html 下载 API | — |
| 版本 | `persist_doc_draft` meta 含 gaps；版本字段待统一 | `doc_service.py` |
| 预览图 | Batch 3 产出后 html 引用 | 依赖 proto preview |

---

## 3. 设计

### 3.1 五章强制

**Prompt**（`doc_draft.yaml`）：

- 必须且仅这五章一级标题（`# 背景` … `# 验收要点`），顺序固定；缺章由模型补齐「待补充」。
- 禁止额外一级标题。

**后端校验**（`doc_service.validate_doc_structure(md) -> list[str]`）：

- 流式结束后校验；warnings 写入 `meta.structure_warnings`；严重缺章时 gaps 增加 synthetic gap。
- 不改变 SSE 字节流，仅 post-process。

### 3.2 流式 UX：用户气泡

- 用户点击「出文档」→ 立即插入 **user** 气泡文案「正在生成需求文档…」（或带 need 名）。
- SSE delta 累积在 **doc 角色消息** 或专用 `DocDraftCard` 流式区（保持现有 message 模型）；进度条在卡片顶部。
- 完成后 user 气泡可更新为「已请求文档 v{N}」轻量状态（可选 PATCH meta）。

### 3.3 react-markdown 组件

- 共享 `MarkdownView`：`web/src/components/common/markdown-view.tsx`
- 依赖：`react-markdown`、`remark-gfm`；`components` 白名单（`a` 仅 `http(s)`）。
- 用于：`DocDraftCard`、`api-need-workspace` doc tab、`doc-export` 预览。

### 3.4 导出 API

`GET /api/v1/needs/{need_id}/doc/export?format=md|html`

- 取最新 `role=doc` 消息正文；无则 404 `DOC_NOT_FOUND`。
- **md**：`Content-Disposition: attachment; filename="{need_id}-prd.md"`。
- **html**：模板渲染五章 + gaps 摘要表 + 每页原型预览图（`proto preview` ready 则 `<img>`；stub 用占位）。
- 自包含：CSS inline；不引用外部 CDN（内网友好）。

### 3.5 `make?tab=doc` 三态

- Tab 内 Segmented：**预览 | HTML | 源码**
- 预览：`MarkdownView`
- HTML：调用 export html → `blob:` URL `window.open`
- 源码：`<pre>` 或代码块只读
- 工具栏：**下载 .md** / **下载 .html**

### 3.6 DocDraftCard 版本

- `meta.draft_version: int` 每次 `persist_doc_draft` 递增（同 need 维度）。
- 卡片标题旁徽章 `v{draft_version}`；`updated_at` 显示本地时间。

---

## 4. 错误处理

| 场景 | 处理 |
|------|------|
| 无定稿原型出文档 | 保持现有 400/业务错误 |
| 结构校验警告 | 卡片底部黄条列出 |
| export 无 doc | 404 + 前端 toast |
| html 图拉取失败 | 省略该图，脚注说明 |

---

## 5. 测试

**后端**

- `validate_doc_structure` 五章齐全/缺章。
- export md/html content-type 与附件名。
- `draft_version` 递增。

**前端**

- `MarkdownView` 渲染 heading/list vitest snapshot（stub）。
- doc tab 三态切换 smoke。

**冒烟**

定稿 proto → 出文档流式 → 预览渲染 → 下载 md/html → html 含至少一章与图占位。

---

## 6. 风险

- react-markdown bundle 增大：仅 doc 路由 dynamic import。
- html base64 图体积：大图改 API 相对路径 + 导出时服务端内联。
- 五章强制与短需求冲突：允许「待补充」占位段。