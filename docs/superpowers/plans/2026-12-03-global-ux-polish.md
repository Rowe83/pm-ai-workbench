# Batch 5：全局体验打磨 Implementation Plan

> **For agentic workers:** Use superpowers:executing-plans. Checkbox steps.

**Goal:** 列表空态组件、无决策引导、文案视觉 pass；可选 stub conftest 与 vitest alias 修复。

**Architecture:** 单一 `EmptyState`；`DecisionGuidanceBanner`；浅层文案替换；测试配置小改。

**Tech Stack:** Next.js · Tailwind · shadcn · Vitest · pytest

**Spec:** [`../specs/2026-12-03-global-ux-polish-design.md`](../specs/2026-12-03-global-ux-polish-design.md)

## Global Constraints

- 不新增业务 API（只读现有 Need 字段）
- 单文件 ≤500 行；新建组件保持精简
- 技术债 Task 标 **可选**；时间不够可跳过 GX.4
- Human Pass 每 Task

## File map

| Path | Responsibility |
|------|----------------|
| `web/src/components/shell/empty-state.tsx` | 共享空态 |
| `web/src/components/shell/empty-state.test.tsx` | 单测 |
| `web/src/components/need-workspace/decision-guidance-banner.tsx` | 无决策引导 |
| `web/src/components/need-workspace/decision-guidance-banner.test.tsx` | 单测 |
| `web/src/components/need-workspace/make-list.tsx` | 空态 + 文案 |
| `web/src/components/think/thread-rail.tsx` | 空态 |
| `web/src/components/library/library-item-list.tsx` | 空态 / 无结果 |
| `web/src/components/need-workspace/api-need-workspace.tsx` | banner |
| `web/src/components/think/think-workspace.tsx` | 按钮文案 |
| `docs/copy-guidelines.md` | 节选替换表（可选文档） |
| `api/tests/conftest.py` | stub 默认（可选） |
| `web/vitest.config.ts` | alias 核对 |
| `docs/testing.md` | stub 说明（可选） |

## Locked constants

- Storage dismiss: `pm-ai-decision-banner-dismiss-{needId}`
- EmptyState test id: `data-testid="empty-state"`

---

### Task GX.1: EmptyState 组件

**Files:** `empty-state.tsx`, test

- [ ] Props 类型完整；`aria` on CTA
- [ ] Vitest：title + link href

### Task GX.2: 三大列表接入

**Files:** `make-list.tsx`, `thread-rail.tsx`, `library-item-list.tsx`

- [ ] 加载完成且 `items.length===0` 显示 EmptyState
- [ ] 错误态「重试」接现有 refetch
- [ ] 人工截图三种空态

### Task GX.3: DecisionGuidanceBanner + 文案 pass

**Files:** `decision-guidance-banner.tsx`, `api-need-workspace.tsx`, think/make 文案 touch

- [ ] `has_decision === false` 显示；dismiss sessionStorage
- [ ] Vitest banner 显示/隐藏
- [ ] 按规格 §3.3 表替换高频 toast/按钮（grep `加载失败` 等）

### Task GX.4: 可选测试基建

**Files:** `api/tests/conftest.py`, `web/vitest.config.ts`, `docs/testing.md`

- [ ] autouse stub 默认；全量 `pytest -q` 无回归
- [ ] vitest `@` alias 与 `tsc` 一致；修 1–2 个失败 import 用例
- [ ] 文档一句 env 说明

---

## Spec coverage

| Spec § | Task |
|--------|------|
| §3.1 EmptyState | GX.1–GX.2 |
| §3.2 无决策引导 | GX.3 |
| §3.3 文案视觉 | GX.3 |
| §3.4 技术债 | GX.4（可选） |

## Placeholder scan

- 无 W4/W5/W6、i18n、暗色模式大改。

## Suggested commit order

1. `feat(web): shared empty states`
2. `feat(web): decision guidance banner`
3. `chore(test): stub default and vitest alias`（若做 GX.4）