# 一期后续实现计划（对照 DSL 补充说明 × 差距文档）

- **状态**：Accepted（2026-11-28）

> **For agentic workers:** 本文件是 **程序级波次计划**，不是单功能 TDD 勾选表。每个 Wave 须先开独立切片规格 → `writing-plans` 微任务计划 → Subagent-Driven + 人工 Pass。REQUIRED：实现时按该 Wave 的切片 plan 执行，勿在本文件内直接堆巨型实现步骤。

**Goal:** 在 P.4 / P.4.b / Proto-Gen+ 已收口的基础上，按补充说明一期目标补齐「第二轮可改、可演、可查缺口、可钉版本交付」的最小闭环；与差距文档 [`../specs/2026-11-28-dsl-phase1-gap.md`](../specs/2026-11-28-dsl-phase1-gap.md) §8 对齐。

**Architecture:** 继续「一条需求一条流水线」+ Proto DSL 为源头；AI 一律 `AiGatewayAdapter`；小步切片、每 Wave 可测可 Pass。不捆绑 D2C / DSL 双向面板 / 多人实时。

**Tech Stack:** Next.js App Router + Tailwind + shadcn · FastAPI + SQLAlchemy + Pydantic · pytest · 既有 `protos` JSONB

**依据：**

| 文档 | 用途 |
|------|------|
| [`../specs/2026-11-28-dsl-phase1-gap.md`](../specs/2026-11-28-dsl-phase1-gap.md) | 差距与 Proto 专章 |
| [`../specs/2026-11-26-proto-capability-roadmap-design.md`](../specs/2026-11-26-proto-capability-roadmap-design.md) | 原路线图 |
| [`2026-11-05-pm-ai-workbench-p0-pipeline.md`](./2026-11-05-pm-ai-workbench-p0-pipeline.md) | 既有 P0 流水线（本计划 **接续** 其后，不推翻已完成 Wave） |
| 补充说明 F01–F09 | 一期验收口径 |

---

## 0. 已完成基线（勿重做）

| 切片 | 状态 | 覆盖 |
|------|------|------|
| Wave A/U/K/D/T（主体） | ✅ | UI / 知识库 / Need / Decision / Think |
| P.4 | ✅ | generate / GET / PATCH / finalize |
| P.4.b | ✅ | NL props patch + AI dock |
| Proto-Gen+ | ✅ | FrameTree · layoutIntent · 分层画布 |

**当前产品能力一句话：** 单需求：结论 → 可分层探索稿 → props 级 AI 改 → 定稿门禁。

---

## 1. 默认拍板假设（写入计划；人工可改）

> 差距文档 §4.1 三项分歧，本计划采用下列 **默认假设**。若产品否决，先改本节再开对应 Wave 规格。

| ID | 议题 | 默认假设 | 理由 |
|----|------|----------|------|
| H1 | F01 项目实体 | **本期不做 Project 表**；继续 `biz_code` / 单租户近似 | 不挡 Proto 主缺口；项目边界另开模型波 |
| H2 | F03 多对多原型 | **坚持一 Need 一 proto 行**；多页用 `pages[]`；「新建/引用/共页」整包后置 | 避免未定模型拖死 Edit/Ix |
| H3 | F06 / F08 提前 | **一期纳入**：Edit 后立刻 Ix 最小可运行；Doc/gaps 与 Ver/分享钉版本进一期尾部 | 对齐补充说明「提前到一期」 |

**本期明确不做（⏸）：** DSL↔画布双向面板 · D2C · 截图逆向 · 多人实时 · 插件市场 · 完整拖拽编辑器 · 多步 Undo/Redo（Edit 仅单步 Undo）。

---

## 2. 目标波次总表

| 次序 | Wave ID | 主题 | 补齐 F | 依赖 | 产出规格/计划（待开或已有） |
|------|---------|------|--------|------|---------------------------|
| 0 | W0 | 文档锁定 | — | Gen+ 已完成 | 本文件 + gap Accepted + Edit design |
| 1 | **W1 Proto-Edit** | tree-patch + 单步 Undo + Dock 模式 | F05 主体 | Gen+ | ✅ Spec + Plan + 实现（`db11afd` / `8e7d926`） |
| 2 | **W2 Proto-Ix-min** | interactions + 预览主/异路径（无弹层） | F06 最小 | W1 | ✅ Spec + Plan + 实现（`63384ed` / `8a3bf0c` / `ea631eb`）：[`../specs/2026-11-28-proto-ix-min-design.md`](../specs/2026-11-28-proto-ix-min-design.md) · [`2026-11-28-proto-ix-min.md`](./2026-11-28-proto-ix-min.md) |
| 3 | **W3 Doc + Gaps** | 定稿 preflight + DocAgent 草稿与 gaps | F09 + P.5 | W1（≥Gen+） | ✅ Spec + Plan + 实现（`9e3882a` / `70a6007` / `1da73c0` / `5a50ee8` / `3b28b92` / `f622dc2` / `8049b45` / `d894142`；hotfix `2c1c8ff` orphan→warning）：[`../specs/2026-12-02-proto-doc-gaps-design.md`](../specs/2026-12-02-proto-doc-gaps-design.md) · [`2026-12-02-proto-doc-gaps.md`](./2026-12-02-proto-doc-gaps.md) |
| 4 | **W4 Ver + Share-pin** | 可回看版本 / Diff 雏形 + 分享钉版本 | F08 最小 | W1 | 待开 |
| 5 | **W5 Trace-light** | 选中查结论；orphan/缺来源提示加强 | F07 切片 | W1 | 待开；可与 W3 交错 |
| 6 | W6（可选） | Proto-DS 轻量 Token / 主题 | F04 规范 | W1 | 后置可插 |
| — | 后置 | F01 Project · F03 多对多 · Engine · D2C | — | 一期后 | — |

```text
W0 文档锁定
  → W1 Proto-Edit（F05）
       → W2 Proto-Ix-min（F06）
       → W3 Doc+Gaps（F09）     ⎫ 可交错起规格
       → W4 Ver+Share（F08）    ⎬ 建议顺序：W2 → W3 → W4
       → W5 Trace-light（F07）  ⎭ 可与 W3 并行设计
  →（可选）W6 DS
```

**相对原路线图变化：** 原「Edit → Ix → Ver、Doc 任意插入」保留；按补充说明把 **Ix / Ver / Doc** 明确排进一期后续，而不是无限后置。

---

## 3. 各 Wave 范围与验收（程序级）

### W0 — 文档锁定

- [x] gap 文档状态 → Accepted（2026-11-28）  
- [x] 本计划 Accepted（2026-11-28）  
- [x] 完成 Proto-Edit 切片设计规格（[`../specs/2026-11-28-proto-edit-design.md`](../specs/2026-11-28-proto-edit-design.md) Accepted）· 实现计划 [`2026-11-28-proto-edit.md`](./2026-11-28-proto-edit.md)  
- [x] pipeline 增加本计划指针（轻量）

**Pass：** W0 完成；W1 实现已落地（待本收口文档 Pass 后标 M1）。

---

### W1 — Proto-Edit（✅ 实现完成 · 文档收口中）

**目标：** NL 区块级局部重绘 + 单步 Undo + Dock 样式/结构模式。

**范围内（已拍板）：**

| 项 | 约定 |
|----|------|
| API | `POST .../proto/tree-patch`；`POST .../proto/undo`；props 仍 `/proto/patch` |
| 粒度 | 子树替换 `{ targetNodeId, newSubtree, elementsDelta? }` |
| Undo | `previousSnapshot`；props 与 tree-patch 成功均刷新 |
| Dock | 显式「样式 \| 结构」；结构模式带 `focusNodeId` |
| 校验 | Gen+ 白名单 + bind/pageId；失败不落库 |
| final | 403 `PROTO_FINAL`；version 规则与 P.4.b 一致（不因 patch/undo 升版） |

**非目标：** 多步 Undo、Redo、跨页确认流、拖拽编辑器、自动 intent 路由。

**验收（对齐 F05 主体）：**

1. 结构模式可改中台/H5 区块且画布可见  
2. Undo 一次回改前  
3. 样式 props 回归  
4. pytest + 画布冒烟  

**执行：** 先写 `…-proto-edit-design.md` → `writing-plans` → 按 Pass 实现（建议 Task 切分：BE tree-patch → BE undo → FE dock 模式 → 冒烟）。

---

### W2 — Proto-Ix-min（✅ 实现完成 · 文档收口中）

**目标：** 编辑与预览同模型下，跑通 **一条主路径 + 一条异常路径**（含重置）。

**范围内（最小集）：**

- DSL 增加有限交互字段（事件 / 动作白名单：如 `navigate`、`openOverlay`、`setState`）  
- 页面级状态声明（沿用/扩展 empty|error|loading + 业务态枚举子集）  
- 模拟数据：document 内或旁路 JSON fixture（不做完整数据平台）  
- 画布「预览」模式：可点击主路径；失败态可演示；一键重置  

**非目标：** 完整表达式引擎、角色权限模拟、全组件事件表。

**验收：** H5 或 admin 样例各至少 1 条主路径 + 1 条异常；编辑改文案后预览仍一致。

---

### W3 — Doc + Gaps（✅ 实现完成 · 文档收口中）

**目标：** 定稿前缺口提示 + 定稿后文档草稿（只读依赖 `proto_final`）。

**范围内（已落地）：**

- 定稿检查：`BIND_INVALID` / `NAV_TARGET_MISSING` error；`TREE_MISSING` / `ORPHAN_LOW` warning（orphan 临时不挡定稿，待 Trace-light）  
- DocAgent：Decision + final proto → markdown 草稿 + gaps；NeedMessage `role=doc` 落库；`doc_ready`  
- SSE `token` / `gaps` / `done` / `error`；chat 卡片 + `make?tab=doc`  

**非目标：** 完美条款对齐、人工段落冲突合并（可列提示）。

**验收：** finalize 前可见检查结果；final 后可生成文档并列出 gaps。

**实现 commits：** `9e3882a` W3.1 · `70a6007` W3.2 · `1da73c0` W3.3 · `5a50ee8` W3.4 · `3b28b92` W3.5 · `f622dc2` W3.6 · `8049b45` W3.7 · `d894142` W3.8 · hotfix `2c1c8ff`

---

### W4 — Ver + Share-pin（F08 最小）

**目标：** 「可回看的一版」+ 分享钉住该版。

**范围内：**

- 确认批次或「打版本」动作 → 不可变快照（表或对象存储）  
- 列表回看 / 打开只读画布  
- 分享链接绑定 `snapshotId`（评审者见钉住版；作者 explore 可继续改）  
- 结构化 Diff 雏形（页/元素级，可极简）  

**非目标：** 完整 CRDT、评论锚对象、多分支试稿。

**验收：** 钉版本后改草稿不影响分享页；可恢复快照为新当前（形成新 explore）。

---

### W5 — Trace-light（F07 切片）

**目标：** 选中元素看到关联结论/来源；缺来源可提示。

**范围内：**

- 右侧/浮层展示 `docClauseId` / Decision 条目摘要  
- 无法定位的引用提示  
- （可选）从结论反查元素列表  

**非目标：** 共享业务规则引擎、跨需求影响分析全量（依赖 H2 后置）。

---

### W6 — Proto-DS（可选交错）

Token / 主题色 / 组件清单扩容；不挡 W1–W5 主线。

---

## 4. 与既有 pipeline 的接续方式

在 [`2026-11-05-pm-ai-workbench-p0-pipeline.md`](./2026-11-05-pm-ai-workbench-p0-pipeline.md) 中：

- **P.4 / P.4.b / Proto-Gen+** 保持已完成标记  
- **P.5** 不再「无序暂缓」：排入本计划 **W3**（Edit 后、可与 Ix 交错起规格）  
- **P.6 Package + Share** 与本计划 **W4** 对齐（分享钉版本优先于大而全 Package）  
- 新增指针：后续波次以 **本文件** 为准，直至一期收口  

不删除历史 Wave 记录；本文件是 **Gen+ 之后的执行权威顺序**。

---

## 5. 里程碑与停点

| 里程碑 | 定义 | 停点 |
|--------|------|------|
| M0 | W0 文档 Accepted | 开 W1 规格 |
| M1 | W1 Pass | 「第二轮结构可改」 |
| M2 | W2 Pass | 「可运行演示」 |
| M3 | W3 Pass（实现完成；文档收口待本文件/切片 plan Pass） | 「定稿可检查 + 有文档草稿」 |
| M4 | W4 Pass | 「可送审钉版本」 |
| M5 | W5 Pass（可与 M3 前后） | 「元素可追溯」 |
| 一期 Proto 收口 | M1–M4 必达；M5 建议达 | 再议 F01/F03 模型波 |

每 Wave：**规格 Accepted → 切片 plan → 实现（Pass 门禁）→ 再下一 Wave**。禁止跨 Wave 连做。

---

## 6. 风险与依赖

| 风险 | 缓解 |
|------|------|
| H2 被否（必须多对多） | 插入 **W1.5 Proto-Assoc** 模型波，推迟 W2 |
| Ix 范围膨胀 | 死守白名单动作 3～5 个；样例驱动 |
| Ver 与 Edit 快照概念混淆 | Edit=`previousSnapshot`（单步）；Ver=显式不可变版本 |
| Doc 早于 Ix | 允许：gaps 可不含跳转检查；Ix 后增强定稿检查 |

---

## 7. 立即下一步（人工）

1. ~~Accepted 本计划 / gap / Edit 规格~~  
2. ~~W1 Proto-Edit 实现~~（`db11afd` BE · `8e7d926` FE）  
3. Edit.3 文档收口 Pass 后 → 开 **W2 Proto-Ix-min** 切片规格  

---

## 8. 修订记录

| 日期 | 说明 |
|------|------|
| 2026-11-28 | 初稿：Gen+ 后一期后续波次重排；锁定 H1–H3 默认假设 |
