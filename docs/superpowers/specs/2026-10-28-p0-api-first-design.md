# P0 API-First 执行策略（UI 待定）

- **日期**：2026-10-28
- **类型**：执行策略 / 范围门控（补充现行 P0 修订设计，不替代之）
- **状态**：已确认
- **关联**：
  - 需求：[`../../pm-ai-workbench/pm-ai-workbench-requirements.md`](../../pm-ai-workbench/pm-ai-workbench-requirements.md)
  - 现行设计：[`2026-10-23-pm-ai-workbench-p0-revision-design.md`](./2026-10-23-pm-ai-workbench-p0-revision-design.md)
  - 微任务：[`../plans/2026-10-27-pm-ai-workbench-p0-micro-tasks.md`](../plans/2026-10-27-pm-ai-workbench-p0-micro-tasks.md)

## 1. 背景与决策

产品工作台原型与 UI 设计尚未定稿。为避免前端实现被过早锁定，P0 近期采用 **方案 A：API 竖切到定稿**：优先交付后端与 HTTP 契约，用 `pytest` + API 调用验收主路径；工作台页面（微任务 T10–T12）暂停，待 UI 确认后再开。

本文件只定义 **执行顺序与范围门控**。业务规则、数据模型、Agent 行为仍以现行 P0 修订设计规格为准。

## 2. 目标

在不依赖浏览器 UI 的前提下，打通 P0 生产质量闭环的服务端能力：

建需求（多标签）→ 引导完善 Spec → 完备度门禁 → 生成带 `REQ` 标注的原型 HTML → 合规预检 → PM 确认定稿 → 导出同一份 HTML。

所有智能体产出仍为草稿，须经显式 finalize 后方可定稿/导出。

## 3. 范围

### 3.1 本期做（Active）

| 波次 | 微任务 | 内容 |
|------|--------|------|
| Wave A | T1.1–T1.3 | Compose、LiteLLM、API 骨架、Health |
| Wave B | T2–T4 | BizLine、需求池 CRUD/状态机、知识库严格标签检索 |
| Wave C | T5–T8.2、T7 | RequirementSpec、完备度、Prompt、AiGateway、Guide/Compliance API |
| Wave D | T9.1–T9.3、T8.3 | PrototypeModel、受信模板渲染、生成/预览/导出、Finalize 门禁 |

### 3.2 本期不做（Paused）

| 微任务 | 内容 | 恢复条件 |
|--------|------|----------|
| T10.1–T10.3 | Next.js 脚手架、api client、需求列表页 | UI 方向确认 |
| T11.1–T11.3 | 引导工作区 UI | 同上 |
| T12.1–T12.4 | 双栏预览页、合规面板 UI、知识库页、UI E2E | 同上 |

### 3.3 明确非目标

- 不定稿工作台视觉、组件皮肤或信息架构
- 不重写整份 P0 修订设计规格或需求文档中的业务结论
- 不将 GrapesJS / OpenUI 等 Generative UI 引入为本期主引擎（与现行设计一致）

## 4. 原型 / 导出立场

- Jinja + DaisyUI/Tailwind **双栏 HTML** 是本期 **默认可替换实现**，用于验证 `RequirementSpec` → `PrototypeModel` → 可预览/可导出草稿。
- 稳定契约优先于模板外观：`RequirementSpec`、`PrototypeModel`、完备度/合规/finalize 门禁、导出 API 形状。
- 模板皮肤、组件库、版式可在 UI 定稿后整体替换，无需推翻领域模型。

## 5. 验收方式

- **主验收**：各微任务「完成标准」中的 pytest / HTTP 断言。
- **端到端（无 UI）**：脚本或手工 curl/httpx 走通「双标签需求 → 引导（可 stub）→ 原型 → 合规 → finalize → 下载 HTML（含 REQ 互跳）」。
- **不做**：依赖真实浏览器页面的 E2E（原 T12.4）延后到 UI 恢复后。

## 6. 文档同步

| 文档 | 变更 |
|------|------|
| 本规格 | 新增，作为 API-first 门控 |
| 根目录 `README.md` | 「仓库现状」注明 UI 待定与 API-first |
| `2026-10-27-pm-ai-workbench-p0-micro-tasks.md` | T10–T12 标注 Paused；执行顺序指向本规格 |

## 7. 恢复 UI 工作的前提

同时满足后再打开 T10–T12：

1. 产品原型 / 工作台 UI 方向已确认（可另立 UI 设计规格）
2. 本期 Active 微任务（至 T8.3 / T9.3）主路径 API 验收通过

## 8. 风险与缓解

| 风险 | 缓解 |
|------|------|
| 默认可视 HTML 被误当作最终产品 UI | README + 本规格明确「可替换默认实现」 |
| Finalize 依赖 `html_snapshot` 导致顺序纠结 | 按微任务说明：先 T9.1–T9.3，再 T8.3 |
| 长期无前端导致契约漂移 | Active 阶段用 Pydantic Schema + 单测锁契约；恢复 UI 时以同一契约接 api client |
