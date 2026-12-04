# Batch 1：知识库打磨 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 上传可解析四类文档并生成摘要关键词；改进切片与同义词检索；侧栏/库页展示检索降级标记。

**Architecture:** 解析器纯函数 → 摘要经 AiGatewayAdapter → 条目落库 reindex；检索路径查询扩展 + 放宽硬滤；前端展示 keywords 与 degraded。

**Tech Stack:** FastAPI, pypdf, python-docx, SQLAlchemy/Alembic, Next.js/Tailwind

## Global Constraints

- 所有 AI 出站仅经 `AiGatewayAdapter`
- Prompt 放 `services/ai_engine/prompts/`
- 单文件前端 ≤500 行；无 `any`
- 扫描 PDF 无 OCR

---

### Task L1.1: 文件解析器

**Files:**
- Create: `api/app/knowledge/parsers.py`
- Create: `api/tests/test_parsers.py`
- Modify: `api/pyproject.toml`（加 `pypdf`, `python-docx`）

- [ ] 实现 `extract_text(filename, raw: bytes) -> str`，按扩展名路由；错误抛带 `code` 的业务异常或 ValueError 映射 400
- [ ] Pytest：utf-8 txt/md、非法类型、空 pdf 模拟
- [ ] 安装依赖

### Task L1.2: keywords 字段 + 摘要服务

**Files:**
- Create: `api/alembic/versions/20261203_0010_library_keywords.py`
- Modify: `api/app/models/library.py`
- Modify: `api/app/schemas/library.py`
- Modify: `api/app/services/library_query.py`
- Create: `services/ai_engine/prompts/library_summarize.yaml`
- Create: `api/app/services/library_summarize.py`
- Create: `api/tests/test_library_summarize.py`

- [ ] 迁移 `keywords JSONB not null default '[]'`
- [ ] summarize 服务：chat → JSON；失败降级
- [ ] serialize / Out schema 含 `keywords: list[str]`

### Task L1.3: 接线 upload

**Files:**
- Modify: `api/app/api/v1/library.py`
- Create/Modify: `api/tests/test_library_upload.py`

- [ ] upload 调 parsers + summarize 再 create/reindex
- [ ] 错误映射 HTTP 400 + detail code

### Task L1.4: 切片与同义词检索

**Files:**
- Modify: `api/app/knowledge/chunking.py`
- Modify: `api/app/knowledge/indexing.py`（heading 前缀）
- Create: `api/app/knowledge/synonyms.py`
- Modify: `api/app/knowledge/retrieve.py`
- Modify/Create: `api/tests/test_synonyms.py`, `api/tests/test_retrieve_hybrid.py`

- [ ] 调默认 token；合并过短块
- [ ] expand_query；hybrid/keyword 使用扩展查询；lexical 用扩展查询
- [ ] 同义词 fixture 断言

### Task L1.5: 前端展示

**Files:**
- Modify: `web/src/lib/library/types.ts`, `map.ts`
- Modify: `web/src/components/library/upload-sheet.tsx`
- Modify: `web/src/components/library/library-item-list.tsx`
- Modify: `web/src/components/think/use-aside-retrieve.ts`
- Modify: `web/src/components/think/aside-panel.tsx`
- Modify: `web/src/components/library/library-view.tsx`（降级标记）

- [ ] accept + keywords chips + degraded badge
- [ ] 清理 `_retrieveQuery` lint（改用或去掉无用 props）

---

## 验收

- Pytest：parsers / summarize / synonyms / upload / retrieve
- 人工：真实文件上传四种格式；关掉 embed 看降级文案
