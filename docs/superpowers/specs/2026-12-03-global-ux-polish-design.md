# Batch 5：全局体验打磨

- **状态**：Accepted（2026-12-03）
- **日期**：2026-12-03
- **父计划**：可用性打磨总览（Usability Polish Master）
- **实现计划**：[`../plans/2026-12-03-global-ux-polish.md`](../plans/2026-12-03-global-ux-polish.md)
- **前置**：Batch 1–4 功能切片可并行，本批次以 **横切 UX** 为主，不阻塞业务逻辑交付

---

## 0. 已拍板决策

| 议题 | 决定 |
|------|------|
| 列表空态 | `/make` 需求池、`/think` 会话轨、`/library` 列表在无数据时统一 **空态插图 + 主文案 + 主 CTA** |
| 无决策引导 | 需求工作区在 **未挂载决策 / `has_decision=false`** 时展示引导条：回 Think 或查看决策 Tab |
| 视觉/文案 | 全站 pass：按钮动词、错误 toast、阶段标签与 `need_stage.py` 文案对齐；间距/字号与 shadcn 默认一致 |
| 技术债（可选） | **stub 测试隔离**（`PM_AI_GATEWAY_MODE=stub` 专用 conftest/fixture）；**Vitest `@/` alias** 与 Next 对齐并修 flaky import |
| 非目标 | W4/W5/W6、登录权限、深色模式重做、全站 i18n |

---

## 1. 目标与非目标

### 1.1 目标

1. 新用户进入三大列表不面对空白屏。
2. 未完成决策的需求有明确下一步。
3. 核心路径文案一致、减少「开发腔」。
4. （可选）测试默认值更清晰，前端单测 import 稳定。

### 1.2 非目标

- OCR、飞书、PDF/Word。
- 多模型 Think、命中来源、文档决策追溯。
- 大规模设计系统换肤。

---

## 2. 现状（已核对）

| 区域 | 现状 | 证据 |
|------|------|------|
| 需求池空态 | 简略文字或无专用组件 | `make-list.tsx` |
| Think 会话轨 | 无会话时列表空 | `thread-rail.tsx` |
| 知识库 | 无结果时弱提示 | `library-item-list.tsx` |
| 决策引导 | 工作区未强调 `has_decision` | `api-need-workspace.tsx` |
| 阶段文案 | 服务端 `stage_label` 已有 | `need_stage.py` |
| 测试 | stub env 散落；vitest alias 偶发问题 | 各 `api/tests`、`web/vitest.config` |

---

## 3. 设计

### 3.1 共享空态组件

`web/src/components/shell/empty-state.tsx`

Props：`icon`（lucide 名）、`title`、`description`、`action?: { label, href }`、`secondaryAction?`。

使用处：

| 页面 | title | CTA |
|------|-------|-----|
| Make 需求池 | 还没有需求 | `href="/think"`「去聊需求」 |
| Think 会话轨 | 还没有会话 | 触发新建会话（现有 handler） |
| Library 列表 | 还没有条目 | 打开上传 Sheet |
| Library 检索无结果 | 未找到相关内容 | 清空筛选 |

### 3.2 无决策引导

- 数据源：`NeedOut.has_decision`（或 decision 列表 empty）。
- 组件：`DecisionGuidanceBanner` 置于 `api-need-workspace` 顶部（非 decision tab 也可见，可 dismiss `sessionStorage`）。
- 文案：「尚未形成结构化决策。建议在聊需求中勾选要点并挂载，或打开决策 Tab 查看。」
- CTA：`Link` → `/think`（带来源 need 若可）、`?tab=decision`。

### 3.3 文案与视觉 pass

**锁定替换表（节选）**

| 原 | 新 |
|----|-----|
| 「加载失败」 | 「加载失败，请稍后重试」 |
| 「删除」确认无后果说明 | 统一引用需求池删除文案模板 |
| 阶段 0–n | 仅展示 API `stage_label`，禁止前端硬编码 |

**视觉**

- 列表行 hover/focus 可见；空态上下 padding `py-16`。
- 错误态使用 `destructive` + `aria-live="polite"`（toast 已有则补 list 内联错误）。

**范围文件**（优先）：

- `make-list.tsx`、`thread-rail.tsx`、`library-item-list.tsx`
- `think-workspace.tsx`（发送/挂载按钮）
- `api-need-workspace.tsx`（tab 标签与空产物）

### 3.4 可选技术债

**API stub 隔离**

- `api/tests/conftest.py`：`autouse` fixture 当无 `PM_AI_GATEWAY_MODE` 时设为 `stub`。
- 文档：`api/README` 或 `docs/testing.md` 一句说明 live 测试需显式 env。

**Vitest alias**

- 确认 `web/vitest.config.ts` `resolve.alias['@']` 与 `tsconfig` 一致。
- 修复任何使用相对路径绕过 `@/` 的测试 import（grep 后小范围改）。

---

## 4. 错误处理

| 场景 | 处理 |
|------|------|
| 空态 CTA 无权限（未来） | 本轮无登录，忽略 |
| Banner dismiss | `sessionStorage` key per needId |
| 列表加载错误 | EmptyState 换错误变体 +「重试」按钮 |

---

## 5. 测试

**前端 Vitest**

- `EmptyState` 渲染 action href。
- `DecisionGuidanceBanner`：`has_decision=false` 显示，true 隐藏。

**后端**

- 可选 conftest：默认 stub 不破坏现有套件（跑全量 pytest 无新增失败）。

**冒烟**

清空本地数据 → 三列表空态可见 CTA；打开无决策 need → banner；文案 spot check。

---

## 6. 风险

- 过度统一导致信息丢失：空态描述保留一行场景说明。
- Banner 打扰老用户：dismiss 持久化到 session。