# 需求池闭环：聊需求 · 需求池 · 知识库（最小闭环）

- **状态**：Accepted（2026-12-02）
- **日期**：2026-12-02
- **范围定位**：一期后续中的「需求池闭环」切片，独立于 W0–W5 Proto 波次
- **前置**：Proto-Doc+Gaps（W3）已完成；Think 挂载（`attach-need`）、检索日志（`RetrievalLog`）、需求阶段计算（`need_stage.py`）已存在
- **不包含**：细节优化（留给后续会话）、需求工作区深 Tab、收集箱、多模型/辩论/专家团、知识库向量升级
- **实现计划**：[`../plans/2026-12-02-need-pool-closure.md`](../plans/2026-12-02-need-pool-closure.md)

---

## 0. 已拍板决策

| 议题 | 决定 |
|------|------|
| 闭环范围 | 最小闭环（方案 1）：列表接真 API、挂载后可见、引用可见；细节优化与大改后置 |
| 新建需求 | 只从聊需求挂载产生；「＋新建需求」跳 `/think`，不提供空白新建 |
| mock 种子需求 | 本轮保留（列表中标注「演示」），后续移除 |
| 知识库引用 | 复用检索日志，**不建新表**，读时按 `thread_id` 反查 |
| 删除语义 | 硬删 + 级联；删需求时保留来源会话并解绑（沿用 `threads.need_id ON DELETE SET NULL`） |
| 单独删会话 | 已挂载需求的会话**拒绝删除**（`409 THREAD_ATTACHED`）；未挂载可直接硬删 |

---

## 1. 目标与非目标

### 1.1 目标

1. 需求池列表 `/make` 展示真实需求（来自 `GET /api/v1/needs`），字段含名称、阶段、下一步、归档、来源对话、更新时间。
2. 聊需求挂载成需求后，需求立即出现在需求池，并可进入工作区。
3. 挂载时聊天里注入过的知识库条目，在需求工作区可见，并可跳回知识库。
4. 需求与会话可删除（硬删），规则明确、不留悬挂数据。

### 1.2 非目标

- 需求工作区深 Tab（结论 / UI / 图 / 交付包）的完善。
- 收集箱接真 API。
- 移除 mock 种子数据（后续会话做）。
- 细节体验优化（排序、筛选、搜索、空态文案等）。
- 权限与多用户（当前仅 `owner_id` 字段，无登录体系）。

---

## 2. 现状（已核对）

| 能力 | 现状 | 证据 |
|------|------|------|
| 需求列表 API | 已有 `GET /api/v1/needs`，返回 `stage` / `stage_label` / `next_action` | `api/app/api/v1/needs.py`、`api/app/services/need_query.py` |
| 前端需求池 | `MakeList` 仍读 `mockDb.needs` | `web/src/components/need-workspace/make-list.tsx` |
| 挂载 | `POST /threads/{id}/attach-need` 创建 Need + Decision，线程 `need_id` 绑定，前端跳 `/make/{id}?tab=decision` | `api/app/services/attach_need.py`、`web/src/components/think/think-workspace.tsx` |
| 知识库注入 | 聊需求时按消息携带 `chunk_ids`，写 `RetrievalLog`（含 `thread_id`、`hit_ids`、`effective_corpus_desc=source=chunk_ids;biz=…`） | `api/app/services/chunk_inject.py`、`api/app/models/library.py` |
| 删除接口 | **不存在**（需求与会话均无 DELETE） | 全仓 `router.delete` 无匹配 |
| 外键级联 | `protos` / `need_messages` / `decisions` → `needs` 为 `ON DELETE CASCADE`；`threads.need_id` 为 `ON DELETE SET NULL`；`threads` → `thread_messages` 为 `CASCADE` | 各 `models/*.py` |
| 迁移 | Alembic 管理，本方案**无 schema 变更** | `api/alembic/versions/` |

---

## 3. 设计

### 3.1 需求池列表（前端）

- `MakeList` 数据源改为 `GET /api/v1/needs`（默认排除归档，可切换显示归档）。
- 列表行展示：名称、`stage_label`、`next_action.label`（已交付态显示绿色）、归档标记、来源对话标题（来自线程 `need_id` 反查，或列表接口附带 `source_thread_id` / `source_thread_title`，见 §5 待确认）、`updated_at`。
- 行点击进入 `/make/{id}`。
- mock 种子需求与 API 需求**合并展示**，mock 行标注「演示」且不可删除，待后续移除。
- 「＋新建需求」跳转 `/think`。

### 3.2 挂载后的链路

- 保持现有 `attach-need` 行为与跳转（`/make/{id}?tab=decision`）。
- 需求列表刷新后即可见新需求（列表为请求时拉取，无需额外推送）。

### 3.3 知识库引用

**后端**：新增只读接口

`GET /api/v1/needs/{need_id}/library-refs`

逻辑：

1. 取需求绑定的线程（`Thread.need_id == need_id`）。无线程则返回空列表。
2. 查询 `RetrievalLog`：`thread_id == 线程 id` 且 `effective_corpus_desc` 以 `source=chunk_ids` 开头（仅聊天注入，排除其它检索日志）。
3. 展开 `hit_ids` → `LibraryChunk` → `LibraryItem`，按条目去重。
4. 返回 `[{ libraryItemId, title, bizName, chunkCount }]`。
5. 条目已被删除时跳过该条（不报错）。

**前端**：需求工作区（`tab=decision` 或产物栏）新增「引用的知识条目」区块；每项链接到 `/library` 对应条目。空态文案「本需求未引用知识库」。

### 3.4 删除

**删需求** `DELETE /api/v1/needs/{need_id}`

- 硬删 `needs` 行，由数据库级联清理 `protos`、`need_messages`、`decisions`。
- 挂载它的线程：`need_id` 置空（已由外键完成）；线程状态复位为可挂载（具体枚举值在计划中核对）。线程与其消息**保留**。
- `retrieval_logs` **保留**（审计用途），其 `need_id` 允许悬挂，不做清理。
- 成功返回 `204`；需求不存在返回 `404 NEED_NOT_FOUND`。
- 事务：单次提交。

**删会话** `DELETE /api/v1/threads/{thread_id}`

- 若 `thread.need_id` 非空 → `409 THREAD_ATTACHED`，前端提示「该会话已挂载需求，请先删除对应需求」。
- 否则硬删线程（消息由 `CASCADE` 清理）。
- 未挂载线程不存在 decisions（decisions 只在挂载时创建），无需额外清理。
- 不存在返回 `404 THREAD_NOT_FOUND`（沿用现有 `_get_thread` 语义）。

**前端入口**：需求池行菜单「删除需求」；会话列表行菜单「删除会话」（已挂载的置灰并提示）。两者都需二次确认对话框，明确写「不可恢复」。

### 3.5 数据与迁移

- 不新增表、不改字段。
- 不做回收站 / 软删。

---

## 4. 错误处理

| 场景 | 处理 |
|------|------|
| 删除不存在的需求/会话 | 404，前端 toast「已不存在」并刷新列表 |
| 删除已挂载会话 | 409 `THREAD_ATTACHED`，前端提示先删需求 |
| 删除 mock 种子 | 前端不展示删除入口（仅 API 数据可删） |
| library-refs 命中已删条目 | 跳过该条，不报错 |
| 网络失败 | 沿用现有 `apiFetch` 错误处理，toast 提示 |

---

## 5. 待实现计划阶段核对（非阻塞）

1. 挂载线程后，线程 `status` 的正确复位值（`ThreadStatus` 枚举）。
2. `effective_corpus_desc` 前缀过滤是否稳定，是否需要改为显式字段（如 `source` 列）避免字符串匹配。
3. 列表接口是否附带来源对话标题，避免前端 N+1 反查。
4. 删除需求后，`RetrievalLog` 悬挂记录对统计页面的影响（当前无统计页，记录即可）。

---

## 6. 测试

**后端（pytest）**

- `GET /needs`：返回 `stage` / `next_action`；默认排除归档。
- `GET /needs/{id}/library-refs`：仅统计 `source=chunk_ids` 日志；去重；跳过已删条目；无线程返回空。
- `DELETE /needs/{id}`：级联删除 proto / messages / decisions；线程保留且 `need_id` 为空；返回 204；不存在 404。
- `DELETE /threads/{id}`：已挂载 409；未挂载成功并级联删消息；不存在 404。

**前端（Vitest）**

- 列表数据合并：API 与 mock 合并，mock 项 `deletable=false`。
- 删除确认流程：确认后调用 API；失败与 409 分支的提示文案。
- 知识库引用区块：空态与有数据两种渲染。

**冒烟**

1. Think 注入知识库 chunk → 挂载 → `/make` 出现该需求 → 工作区显示引用条目 → 点击跳转到知识库。
2. 删除该需求 → 列表消失 → 原会话仍在且可再次挂载。
3. 尝试删除已挂载会话 → 被拒绝并提示。
4. 删除未挂载会话 → 成功。

---

## 7. 风险与运维

- **硬删不可恢复**：依赖二次确认与服务端校验；后续可考虑回收站（本轮不做）。
- **无权限体系**：任何客户端都能删除任意需求，当前仅适用于单人本地/内网环境，上线前需补权限。
- **检索日志悬挂**：删需求后日志保留，历史统计需容忍悬挂 `need_id`。
- **列表性能**：需求量增长后 `GET /needs` 每行都调用 `serialize_need`（含 biz 查询），需在后续会话优化（批量查询 biz）。

---

## 8. 文档与后续

- 本规格通过后，使用 `writing-plans` 产出实现计划（`docs/superpowers/plans/2026-12-02-need-pool-closure.md`）。
- 细节优化与 mock 种子移除，作为后续会话的单独切片。
