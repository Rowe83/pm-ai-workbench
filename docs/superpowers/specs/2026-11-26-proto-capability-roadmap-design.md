# 原型能力增强路线图（Proto Capability Roadmap）

- **状态**：Accepted（2026-11-26）
- **日期**：2026-11-26
- **父规格**：[`2026-11-05-pm-ai-workbench-pipeline-design.md`](./2026-11-05-pm-ai-workbench-pipeline-design.md) §5.4 / §6.2  
- **画布详规（DSL 权威）**：[`2026-11-05-proto-canvas-design.md`](./2026-11-05-proto-canvas-design.md)  
- **基线切片**：[`2026-11-25-p4-proto-generate-finalize-design.md`](./2026-11-25-p4-proto-generate-finalize-design.md)、[`2026-11-25-p4b-proto-nl-patch-design.md`](./2026-11-25-p4b-proto-nl-patch-design.md)  
- **波次**：规划文档；**本文件不含实现计划与具体 API 字段表**  
- **实现计划**：各波另开切片规格后再 `writing-plans`

---

## 0. 背景与拍板

产品侧希望原型在「造 / 改 / 演 / 稳 / 交」上接近完整工具能力（多模态生成、设计系统、画布编辑、交互预览、DSL 引擎、版本、D2C 等）。相对当前 P.4 / P.4.b 基线，该清单 **不可单波交付**。

已拍板：

| 项 | 决定 |
|----|------|
| 文档形态 | 独立路线图规格（不污染 P.4 切片） |
| 粒度 | 分期地图 + **锁定下一波 Proto-Gen+ 验收提纲** |
| 与 P.5 Doc | **原型优先**：至少完成 Proto-Gen+ 后再开 Doc |
| 本期不做 | **DSL↔画布双向（含 DSL 面板）**、**DSL→React/HTML 等 D2C 导出** |
| Gen+ / Edit 结构目标 | 必须能支撑 **中台管理页** 与 **复杂 H5** 的页面结构，而非扁平原件列表 |

---

## 1. 基线与总原则

### 1.1 基线（已落地）

- `protos` 表 + camelCase `ProtoDocument` JSONB  
- `generate` / 手改 `PATCH` / NL `POST .../proto/patch`（props）/ `finalize`  
- NeedChat 真 proto 卡；画布 API 读写 + AI dock  
- DSL 字段与布局语义以画布详规为准；本文件只定分期

### 1.2 总原则

1. **一条流水线**：结论 → 探索稿 → 改稿 → 定稿 →（之后）文档。  
2. **Proto DSL 为源头**：画布 / 预览 / 日后导出均消费同一 document。  
3. **小步切片**：每波可测、可人工 Pass；禁止「编辑器 + 生成 + D2C」捆成一波。  
4. **P.5 Doc 暂缓**：不早于 Proto-Gen+。  
5. **出站统一 `AiGatewayAdapter`**；Key 不下发前端。  
6. 本文件 **不**替代画布详规，**不**写实现任务勾选表。

---

## 2. 分期地图

| 波次 | 主题 | 本期？ | 用户可感知目标 | 依赖 |
|------|------|--------|----------------|------|
| P.4 / P.4.b | 基线 | 已完成 | 生成探索稿、手改/NL 改 props、定稿、画布读写 | — |
| **Proto-Gen+** | 造 | **是（下一实现波）** | 多页更稳；**中台骨架 + 复杂 H5 多区块** 可生成可渲染；角色/层级规范；生成校验加强 | P.4.b |
| **Proto-Edit** | 改 | **是（跟 Gen+）** | NL **局部重绘**（tree_patch）；Undo；在复杂结构上改区块/布局 | Gen+ |
| Proto-DS | 规范 | 后置可交错 | Token、模板/标准组件库 | Gen+ |
| Proto-Ix | 演 | 后置 | 事件跳转、四态深化、沉浸预览 | 建议 Edit 后 |
| Proto-Engine（产品化） | 稳 | **本期不做双向面板** | 只读/可写 DSL 面板、画布↔DSL 产品化双向同步 | — |
| Proto-Ver | 史 | 后置 | 里程碑快照、结构化 Diff、回滚 | — |
| **Proto-D2C** | 交 | **本期不做** | DSL→React / Vue / HTML 等导出 | — |
| P.5 Doc | 文档 | 暂缓 | 定稿后出文档 + gaps | **≥ Gen+** |

### 2.1 建议默认顺序

```text
Gen+ → Edit → (DS ∥ 轻量校验增强可嵌在 Gen+/Edit)
     → Ix → Ver
P.5 Doc：Gen+ 完成之后任意插入，但不早于 Gen+
D2C / DSL 双向面板：移出本期
```

### 2.2 本期非目标（写死）

| 项 | 说明 |
|----|------|
| DSL↔画布双向 + DSL 编辑/只读面板 | 整段不做 |
| Design-to-Code 导出 | 整段不做 |
| Sketch / Image → 原型 | 不做 |
| 完整拖拽对齐吸附 / 图层树商业编辑器 | 不做（Edit 只做局部重绘与必要选区，不承诺完整编辑器） |
| 企业组件市场 / Quant-UX | 不做 |

**允许嵌在 Gen+/Edit 内的「稳」**：生成结果 Schema 过滤、有限 self-correct、坏节点降级占位——**不等于** Engine 产品化。

---

## 3. 下一波锁定：Proto-Gen+ 验收提纲

> 详细字段与任务切分：见 [`2026-11-26-proto-gen-plus-design.md`](./2026-11-26-proto-gen-plus-design.md)；Accepted 后 `writing-plans`。本节只锁定验收与边界。

### 3.1 目标

在不推翻 P.4 API 主形态的前提下，使 `generate` 产出的探索稿能稳定表达：

- **中台管理页**：如顶栏 / 侧栏 / 内容区，列表 + 筛选 + 表格或表单，抽屉/弹层占位等骨架。  
- **复杂 H5**：多区块纵向流、导航/底栏、卡片组、表单步骤等常见层级。  

画布可分层渲染；仍可 NL 改 props、可 finalize。

### 3.2 范围内

1. **结构约定**：规范 `pages` / 元素归属 / `role`（或轻量 section/frame 节点——字段在 Gen+ 切片规格锁定）；禁止「仅扁平 3～8 条无层级」。  
2. **生成门禁**：必填键、页内 `pageId`、空页拒绝；非法字段过滤；失败有限次 self-correct。  
3. **Stub fixture**：至少 **1 中台 + 1 H5** 样例，供 pytest 断言结构特征。  
4. **画布**：按区域/区块分层展示（可扩展现 PhoneStage）。  
5. **兼容**：旧探索稿可打开；finalize / NL props 行为保持。

### 3.3 范围外（→ Edit 及更后）

tree_patch、Undo、拖拽编辑器、DSL 面板、D2C、完整 Token 体系、真交互跳转预览。

### 3.4 验收标准

| ID | 标准 |
|----|------|
| A1 | stub/live：`generate` 结果具备中台骨架特征 **或** H5 多区块层级（可双 fixture 覆盖两类） |
| A2 | 每元素合法 `pageId`；校验失败不写坏库（重试或明确错误码） |
| A3 | `/design/{id}` 分层可见（区域/区块可辨） |
| A4 | 定稿门禁与 NL props patch 仍可用 |
| A5 | pytest 覆盖 stub 中台 + H5 结构断言 |

### 3.5 Proto-Edit 预告（不在本波实现）

Edit 须建立在 Gen+ 结构之上：局部重绘能增删改 **区块级** 节点，服务中台/H5 复杂页，而非仅改 props。

---

## 4. 与现有文档关系

| 文档 | 关系 |
|------|------|
| 画布详规 | DSL / 画布交互权威；路线图不改其字段定义，仅指导分期落地 |
| P.4 / P.4.b | 基线已完成；Gen+ 在其上增强生成与渲染 |
| pipeline `P.5` | 保持条目；执行顺序服从本路线图（暂缓至 Gen+ 后） |
| 用户长清单（多模态/DS/Ix/Ver/D2C） | 映射进 §2；本期砍掉项见 §2.2 |

---

## 5. Spec self-review

| 检查 | 结果 |
|------|------|
| 无实现计划 / 无伪代码任务表 | 通过 |
| D2C、DSL 双向已移出本期 | 通过 |
| Gen+/Edit 含中台+H5 结构目标 | 通过 |
| P.5 不早于 Gen+ | 通过 |
| 与画布详规无字段冲突 | 通过（字段留给 Gen+ 切片） |
| 下一刀入口清晰 | 通过：Proto-Gen+ 验收提纲 |

---

## 6. 下一步

1. ~~审阅本文件 → Accepted~~（2026-11-26）  
2. 审阅 [`2026-11-26-proto-gen-plus-design.md`](./2026-11-26-proto-gen-plus-design.md) → Accepted  
3. `writing-plans` → 按 Pass 门禁实现  
4. pipeline 增加 Proto-Gen+ / 路线图指针（可在 Gen+ 收口轻量补链）  
