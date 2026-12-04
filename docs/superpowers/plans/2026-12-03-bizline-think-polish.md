# Batch 2：业务线 × 聊需求打磨 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Need 多业务线并集检索；库导航「公共通用」；Think/Make 默认业务线；`think_solo_turn` 三节输出 + 展示；侧栏注入文案打磨。

**Architecture:** Alembic 联结表 + `sync_need_biz_lines`；扩展 `retrieve.effective_corpus_stmt`；前端解析助手 Markdown 三节；不改 attach/SSE 契约。

**Tech Stack:** FastAPI · SQLAlchemy/Alembic · pytest · Next.js · TypeScript · Vitest

**Spec:** [`../specs/2026-12-03-bizline-think-polish-design.md`](../specs/2026-12-03-bizline-think-polish-design.md)

## Global Constraints

- AI 仅经 `AiGatewayAdapter`；本切片 Think 仍 `chat_stream`，无新模型端点
- Prompt 仅改 `services/ai_engine/prompts/think_solo_turn.yaml`
- 不改 pick / attach 路由语义；`additional_biz_codes` 为可选扩展字段
- TS 无 `any`；单文件 ≤500 行；Human Pass 每 Task 结束停止

## File map

| Path | Responsibility |
|------|----------------|
| `api/alembic/versions/20261203_0020_need_biz_lines.py` | 联结表 + 回填 |
| `api/app/models/need_biz_line.py` | ORM |
| `api/app/models/need.py` | relationship（可选） |
| `api/app/services/need_biz_lines.py` | `sync_need_biz_lines` / `list_ids_for_need` |
| `api/app/services/need_query.py` | `NeedOut.biz_line_ids` |
| `api/app/schemas/need.py` | PATCH body / Out 字段 |
| `api/app/api/v1/needs.py` | PATCH 业务线 |
| `api/app/schemas/thread.py` | `AttachNeedIn.additional_biz_codes` |
| `api/app/services/attach_need.py` | 挂载写联结表 |
| `api/app/knowledge/retrieve.py` | 并集语料 |
| `api/app/services/chunk_inject.py` | corpus_desc 扩展 |
| `services/ai_engine/prompts/think_solo_turn.yaml` | 三节结构 |
| `api/tests/test_need_biz_lines.py` | 迁移 + PATCH + retrieve |
| `web/src/lib/think/parse-think-sections.ts` + `.test.ts` | 三节解析 |
| `web/src/components/think/think-assistant-sections.tsx` | 展示 |
| `web/src/components/think/think-workspace.tsx` | 接入解析 + 默认 biz |
| `web/src/components/library/library-nav.tsx` | 公共通用入口 |
| `web/src/components/library/library-view.tsx` | `publicSpace=general` 筛选 |
| `web/src/components/think/aside-panel.tsx` | 文案 |
| `web/src/lib/needs/types.ts` | `biz_line_ids` |

## Locked constants

- Error: `BIZ_LINE_NOT_FOUND` · `INVALID_PRIMARY_BIZ_LINE`
- Section headers（解析用）: `## 澄清问题` · `## 建议下一步` · `## 可勾选要点`
- Storage: `pm-ai-last-biz-code`

---

### Task BT.1: need_biz_lines 模型与迁移

**Files:** 见 File map 模型/迁移/`need_biz_lines.py`

- [ ] Alembic 建表 + 从 `needs.biz_line_id` 回填
- [ ] `sync_need_biz_lines(db, need, ids, primary_id)` 事务双写
- [ ] Pytest：回填条数、唯一约束

### Task BT.2: API 序列化 + PATCH + attach 扩展

**Files:** `need_query.py`, `schemas/need.py`, `needs.py`, `attach_need.py`, `schemas/thread.py`

- [ ] `NeedOut.biz_line_ids`；列表/详情含字段
- [ ] `PATCH /needs/{id}` 接受 `biz_line_ids` + `primary_biz_line_id`
- [ ] `attach-need` 写 primary + `additional_biz_codes`
- [ ] Pytest：`test_need_biz_lines.py` 覆盖 PATCH/attach

### Task BT.3: 检索并集

**Files:** `retrieve.py`, `chunk_inject.py`, `api/tests/test_need_biz_lines.py`

- [ ] `resolve_effective_biz_line_ids`
- [ ] `effective_corpus_stmt` 支持 id 列表
- [ ] 测试：两 biz 条目 + public 均可召回

### Task BT.4: Think prompt + 三节展示

**Files:** `think_solo_turn.yaml`, `parse-think-sections.ts`, `think-assistant-sections.tsx`, `think-workspace.tsx`

- [ ] 更新 YAML 三节要求
- [ ] Vitest 解析；助手气泡接入分段 UI
- [ ] stub 冒烟一轮对话见三节

### Task BT.5: 库导航公共通用 + 默认业务线

**Files:** `library-nav.tsx`, `library-view.tsx`, `think-workspace.tsx`, attach UI（若独立组件则 `attach-need-dialog.tsx`）

- [ ] 「公共通用」路由/查询参数与列表筛选
- [ ] `localStorage` 默认 biz；挂载多选（主+附）
- [ ] `npx tsc --noEmit` + 相关 vitest

### Task BT.6: 侧栏文案

**Files:** `aside-panel.tsx`, `use-aside-inject-state.ts`（若存在）

- [ ] 空态/成功/降级文案统一
- [ ] 人工扫一眼 Think 侧栏

---

## Spec coverage

| Spec § | Task |
|--------|------|
| §3.1 联结表 | BT.1–BT.2 |
| §3.2 检索并集 | BT.3 |
| §3.3 导航与默认 biz | BT.5 |
| §3.4 Think 三节 | BT.4 |
| §3.5 侧栏文案 | BT.6 |

## Placeholder scan

- 无 OCR / 飞书 / 多模型 Think。
- 工作区多 biz 编辑 UI：规格允许简版只读，完整编辑后置。