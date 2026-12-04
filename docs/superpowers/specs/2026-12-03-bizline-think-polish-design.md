# Batch 2：业务线 × 聊需求打磨

- **状态**：Accepted（2026-12-03）
- **日期**：2026-12-03
- **父计划**：可用性打磨总览（Usability Polish Master）；Batch 1 知识库打磨已完成
- **实现计划**：[`../plans/2026-12-03-bizline-think-polish.md`](../plans/2026-12-03-bizline-think-polish.md)
- **前置**：需求池闭环、知识库 `scope=biz|public` 与 `public_space` 已存在

---

## 0. 已拍板决策

| 议题 | 决定 |
|------|------|
| 需求业务线 | **主业务线**保留 `needs.biz_line_id`；**附加业务线**经 M2M 联结表（`need_biz_lines`）维护，去重且含 `is_primary` |
| 检索语料 | 有效语料 = 需求已选业务线 **并集** + `scope=public`（`design` ∪ `general`）；与 Batch 1 同义词/降级逻辑兼容 |
| 知识库导航 | 侧栏/库页明确 **「公共通用」** 入口（对应 `public` + `public_space=general`），与业务线分区并列 |
| 默认绑定 | Think 新建会话、Make 挂载需求时 **默认选中上次/主业务线**（本地 `localStorage` + 挂载 payload 的 `biz_code`） |
| Think 改动范围 | **仅** 调 `think_solo_turn.yaml` 与助手回合 **展示结构**（澄清问题 / 建议下一步 / 可勾选要点）；**不改** pick / attach / 侧栏注入 API 路径 |
| 侧栏注入 | 文案与空态/错误提示打磨（「注入」「引用」「检索降级」用语统一） |

---

## 1. 目标与非目标

### 1.1 目标

1. 单需求可挂多条业务线；检索与库页筛选按并集语料生效。
2. 用户可在 UI 区分业务线条目与「公共通用」库。
3. 进入 Think / 挂载需求时业务线默认合理，减少手工切换。
4. 聊需求助手回复结构清晰，便于扫读与勾选要点（展示层解析，流式不变）。
5. 侧栏知识注入体验用语一致、空态可理解。

### 1.2 非目标

- W4/W5/W6 波次能力。
- 多模型 / 辩论 / 专家团 Think。
- 命中来源标签（Batch 1 已不做）。
- 修改 attach-need 主流程语义（仍 `POST .../attach-need` + 现有 Decision 逻辑）。
- `BizLineKind` 扩展为多枚举治理平台（本轮仅 UI + 检索并集，种子仍以 `business` 为主）。

---

## 2. 现状（已核对）

| 能力 | 现状 | 证据 |
|------|------|------|
| Need 业务线 | 单列 `biz_line_id` | `api/app/models/need.py` |
| 库条目范围 | `scope` + `public_space` | `api/app/models/library.py` |
| 检索语料 | 单 `biz_line_id`（来自 need 或入参）∪ public | `api/app/knowledge/retrieve.py` → `effective_corpus_stmt` |
| 挂载 | `attach-need` 接受 `biz_code`，经 `resolve_biz_line_id` | `api/app/services/attach_need.py` |
| Think 提示词 | 极简 system，无输出结构约束 | `services/ai_engine/prompts/think_solo_turn.yaml` |
| Think 流式 | 纯文本 delta，无 JSON schema | `api/app/agents/think_agent.py` |
| 库导航 | 已有「公共库」文案，分区不完整 | `web/src/components/library/library-nav.tsx` |
| `BizLineKind` | 仅 `business` | `api/app/models/biz_line.py` |

---

## 3. 设计

### 3.1 数据：Need 多业务线

- 新增表 `need_biz_lines`：`need_id` (FK CASCADE)、`biz_line_id` (FK)、`is_primary` (bool)、`created_at`；唯一 `(need_id, biz_line_id)`。
- 迁移：对每个现有 `needs.biz_line_id` 非空行插入对应联结行 `is_primary=true`。
- **主业务线**仍写 `needs.biz_line_id`（与联结表 primary 保持同步，更新 API 在一事务内双写）。
- `NeedOut` 增加：`biz_line_ids: list[UUID]`（含 primary）、保留 `biz_line_id` / `biz_code` / `biz_name` 兼容旧客户端。

**接口**

- `GET /api/v1/needs/{id}` / 列表序列化附带 `biz_line_ids`。
- `PATCH /api/v1/needs/{id}` body 可选 `biz_line_ids` + `primary_biz_line_id`（校验均存在、且 primary ∈ 集合）。
- `attach-need`：可选 `additional_biz_codes: list[str]`；默认仅 primary；挂载后写入联结表。

### 3.2 检索语料并集

- 新增 `resolve_effective_biz_line_ids(db, need_id) -> list[UUID]`：联结表全量，无联结则回退单列 `biz_line_id`。
- `effective_corpus_stmt` 扩展为 `biz_line_id IN (...)` OR public 分支（与现 `include_public` 一致）。
- Think 侧栏检索：`needId` 存在时传 `need_id`，后端用并集；无 need 时仍传单 `biz_line_id`（会话级选择）。
- `chunk_inject` / `RetrievalLog.effective_corpus_desc`：记录并集 biz id 列表摘要（字符串扩展，保持可解析）。

### 3.3 前端：公共通用 + 默认业务线

- `library-nav`：业务线列表 + **「公共通用」**（筛选 `scope=public` 且 `public_space=general`）；设计规范仍走 `design` 子入口（与 Batch 1 一致）。
- `think-workspace`：`selectedBizCode` 初始化读 `localStorage` key `pm-ai-last-biz-code`，无则种子第一条业务线。
- 挂载对话框：展示主/附加业务线多选（附加可选）；默认主=当前会话业务线。
- `make` 工作区：只读展示多业务线 chips；编辑入口可后置（本轮 PATCH 接口就绪即可，UI 编辑可选简版）。

### 3.4 Think 输出结构（仅 Prompt + 展示）

**Prompt**（`think_solo_turn.yaml`）要求助手在每轮正文末尾固定三个 Markdown 小节（标题字面量）：

1. `## 澄清问题` —  bullet 列表，无则写「暂无」。
2. `## 建议下一步` — 1–3 条可执行建议。
3. `## 可勾选要点` — bullet，每条单行，便于用户点选进 `picked`（**不**自动写入 picked，交互仍为现有消息勾选）。

**前端**（`think-workspace` 或拆 `think-assistant-sections.tsx`）：

- 流式结束后对 assistant 消息做轻量分段解析（按 `##` 标题 split），三个区块用卡片样式展示；正文其余部分照常渲染。
- 不改 SSE 协议、不改 `POST /threads/{id}/messages` 载荷。

### 3.5 侧栏注入文案

- `aside-panel` / `use-aside-inject-state`：统一动词「插入到输入框」；空检索「换个关键词或切换业务线」；注入成功 toast 含条目标题截断。
- 降级标记文案与 Batch 1 一致，避免重复口径。

---

## 4. 错误处理

| 场景 | 处理 |
|------|------|
| PATCH biz 含不存在 id | 400 `BIZ_LINE_NOT_FOUND` |
| primary 不在 biz_line_ids | 400 `INVALID_PRIMARY_BIZ_LINE` |
| 需求无任何业务线 | 检索 API 保持 `NoBizLine`；Think 侧栏提示先选业务线 |
| 解析 Think 三节失败 | 回退整段 `whitespace-pre-wrap` 展示 |

---

## 5. 测试

**后端**

- 联结表迁移 + 双写 primary；PATCH 并集；retrieve 命中 public + 多 biz 条目；attach 带 additional。

**前端（Vitest）**

- `parseThinkSections` 纯函数：完整三节、缺节、无标题回退。
- 默认 biz code 从 storage 读取逻辑（mock localStorage）。

**冒烟**

1. 需求挂主+附业务线 → Think 注入检索可命中两线库 + 公共条目。
2. 库导航进入「公共通用」仅见 general 公共条目。
3. 新开会话默认业务线与上次一致；助手回复见三块结构。

---

## 6. 风险

- 语料并集扩大带来噪声命中：依赖 Batch 1 排序与同义词；必要时后续加 biz 权重（本轮不做）。
- 联结表与 `needs.biz_line_id` 双写不一致：所有写路径走单一 service `sync_need_biz_lines`。