# K.R.6 种子索引回填 + 库页显式搜索提交

- **状态**：Accepted（2026-11-12）
- **日期**：2026-11-12
- **父规格**：[`2026-11-11-knowledge-retrieval-upgrade-design.md`](./2026-11-11-knowledge-retrieval-upgrade-design.md)（下文称 KR 规格）
- **实现计划**：[`../plans/2026-11-12-kr6-backfill-search-submit.md`](../plans/2026-11-12-kr6-backfill-search-submit.md)
- **范围**：重做 Wave K.R 收尾任务 K.R.6；修正库页「输入未完成即 retrieve」的体验缺陷

---

## 1. 背景与问题

KR 规格 K.R.1–K.R.5 已落地切块、embed/rerank、hybrid retrieve、库页命中摘要。剩余缺口：

1. **种子无索引**：`seed_library_items` 直接写入 `published` 的 `library_items`，不走 create/upload 触发的 `reindex_library_item`。本地/演示库 hybrid 搜「验证码」等种子语料时缺少 `library_chunks`，验收失败。
2. **过早检索**：库页以 300ms debounce 把输入框内容当作 query 自动 `POST /library/retrieve`。中文输入或连续键入时，半截词会发起错误检索并刷结果，不符合「输完再搜」预期。

本设计只解决上述两点；不改鉴权、切块算法、RRF/rerank、Need 不向量化等已拍板决策。

---

## 2. 目标与非目标

### 2.1 目标

1. `AUTO_SEED_BIZ_LINES` 启动路径在 seed 之后，对**未就绪**的已发布业务库条目做索引回填，使 stub/live hybrid 可命中种子语料。
2. 库页 hybrid 仅在用户**显式提交**（回车或搜索按钮）后发起；输入过程中不请求。
3. 给出可重复执行的验收路径（API / UI / 自动化），覆盖回填幂等、Need 跳过、显式提交、清空回浏览。

### 2.2 非目标

| 项 | 说明 |
|----|------|
| 全量每次启动重嵌 | 已 `ready` 的条目跳过 |
| 独立管理端「重建索引」产品页 | 已有单条 `POST /items/{id}/reindex` 足够 |
| Agent 侧注入 retrieve | 仍属流水线 P.8 |
| 改 debounce 时长继续自动搜 | 明确改为显式提交，不再自动 |

---

## 3. 方案选择（已确认）

| 决策点 | 选择 | 理由 |
|--------|------|------|
| 回填时机 | 启动时自动，仅 `index_status != ready` | 本地验收零额外步骤；`--reload` 不重复嵌 ready 条目 |
| 回填范围 | `status=published` 且非 Need 投影 | 对齐 KR 规格「Need 本轮不向量化」 |
| 失败策略 | 单条失败标 `failed` 并继续；整段包在 lifespan try/except | 启动永不因回填崩溃 |
| 搜索触发 | 仅回车 / 搜索按钮 → `committedQuery` | 杜绝半截词检索 |

备选已否决：启动全量 reindex（reload 过慢）；仅手动脚本（本地易漏）；长 debounce 自动搜（仍会误触发）。

---

## 4. 后端：种子索引回填

### 4.1 模块

新增 [`api/app/seed/index_library.py`](../../../api/app/seed/index_library.py)：

```text
backfill_library_index(db: Session) -> int
```

行为：

1. 查询候选：`LibraryItem.status == published` 且 `index_status != ready`。
2. **排除** Need 投影：`scope == public` 且 `public_space == need`（与 retrieve 侧「need 不走 vector」一致；种子 need 行若存在亦不得建 chunk）。
3. 对每条调用 `reindex_library_item(db, item.id, embed_fn=get_ai_gateway().embed)`。
4. 单条异常：捕获、尽量将该项标为 `failed`（或依赖 indexing 内部已写 failed）、`db.rollback` 后继续下一条。
5. 返回成功回填条数。

从 [`api/app/seed/__init__.py`](../../../api/app/seed/__init__.py) 导出。

### 4.2 Lifespan 接线

[`api/app/main.py`](../../../api/app/main.py) 在现有 seed 序列中，于 `seed_library_items`（及后续 needs/decisions）之后调用 `backfill_library_index(db)`。仍位于 `if cfg.auto_seed_biz_lines` 与既有 try/except 内：表未迁移时整段静默失败，不阻断启动。

### 4.3 与日常写入关系

| 路径 | 索引 |
|------|------|
| API create / upload / patch 已发布 | 既有 `_reindex_if_published` |
| Seed 插入/更新 | 本回填补齐 |
| 单条 `POST .../reindex` | 人工修复 failed |

不在 `seed_library_items` 内联 reindex，避免 seed 与 gateway/embed 耦合；回填独立可单测。

---

## 5. 前端：显式搜索提交

### 5.1 状态模型

[`web/src/components/library/library-view.tsx`](../../../web/src/components/library/library-view.tsx)：

| 状态 | 含义 |
|------|------|
| `draftQuery` | 输入框受控值；**永不**单独触发 retrieve |
| `committedQuery` | 上次显式提交的词；空 = 浏览模式 |

删除 `SEARCH_DEBOUNCE_MS` / `debouncedQuery` 及相关 `useEffect`。

### 5.2 触发规则

```text
onChange → 只改 draftQuery
Enter（input）或 点击「搜索」→ committedQuery = draftQuery.trim() 的提交语义
  - 非空 → useRetrieve（业务线 / all）走 POST retrieve
  - 空 → 浏览 GET /items
切换 LibraryNav group → draftQuery 与 committedQuery 均清空
```

- `need`：提交后带 `q` 调 list（不 retrieve）；未提交前 list 不带 `q`。
- `design`：仍不搜。
- retrieve 失败：保持现有 toast + `GET /items?q=` 降级（用 **committed** query）。
- 类型 chip 过滤：retrieve 结果上本地 filter；浏览模式可对 draft 做本地过滤（与现网「未提交前也可筛类型」兼容——类型 chip 不依赖 committed）。

### 5.3 UI

搜索行：`Input` + 「搜索」按钮（或等价控件）。`aria-label` 保留；按钮可 `type="button"`，`aria-label="执行搜索"`。占位文案可提示「输入后回车搜索」。

---

## 6. 数据流

```mermaid
flowchart TD
  boot[API lifespan AUTO_SEED]
  seed[seed_library_items]
  backfill[backfill_library_index]
  chunks[library_chunks ready]
  ui[LibraryView]
  draft[draftQuery]
  commit[committedQuery]
  browse[GET library/items]
  retrieve[POST library/retrieve hybrid]

  boot --> seed --> backfill --> chunks
  ui --> draft
  draft -->|"Enter or Search btn"| commit
  commit -->|empty| browse
  commit -->|nonempty biz or all| retrieve
  retrieve --> chunks
```

---

## 7. 测试与验收路径

### 7.1 自动化（实现时必须绿）

| # | 路径 | 断言 |
|---|------|------|
| A1 | `test_index_backfill.py`：无 chunk 的 published 业务条目 → `backfill_library_index` | 返回 ≥1；`index_status=ready`；存在 `library_chunks` |
| A2 | 同上：构造 `public_space=need` 的 published 行 | backfill **不**为其建 chunk；`index_status` 可保持 pending |
| A3 | 对已 `ready` 条目再调 backfill | 成功数 0 或不重复嵌（chunk 数不变） |
| A4 | 既有 `tests/test_retrieve_hybrid.py` / `test_retrieve.py` | 全绿（回归） |
| A5 | 既有 `tests/test_indexing.py` | 全绿 |
| A6 | Web：检索提交契约测（组件或轻量单测） | 仅改 input 不调用 `retrieveLibrary`；触发提交后调用；清空提交后不 retrieve |
| A7 | 既有 `web` library map / 相关 test + `tsc --noEmit` | 全绿 |

命令：

```bash
cd api && python -m pytest tests/test_index_backfill.py tests/test_retrieve.py tests/test_retrieve_hybrid.py tests/test_indexing.py -q
cd web && npm test -- --reporter=dot && npx tsc --noEmit
```

### 7.2 手工 API（本地 stub / live 均可）

前置：`AUTO_SEED_BIZ_LINES=true`，重启 API（lifespan 跑 seed + backfill）。

| # | 路径 | 操作 | 期望 |
|---|------|------|------|
| M1 | 健康 | `GET /health` | `ok` |
| M2 | 业务线 | `GET /api/v1/biz-lines` | 含 `platform`（或种子平台 code）；记下 UUID |
| M3 | 回填生效 | `POST /api/v1/library/retrieve` body：`query=验证码频控`，`biz_line_id=<平台>`，`modes=["hybrid"]` | `hits` 非空；至少一条含 `chunk_content` / 命中相关 snippet |
| M4 | 关键词短查 | 同上 `query=验证码` | 命中含验证码相关种子条目（如频控或反馈相关） |
| M5 | 无 biz | retrieve 不带 `need_id`/`biz_line_id` | `NO_BIZ_LINE` 类 4xx（既有红线） |
| M6 | Need 不向量 | 确认 need 投影条目无依赖 chunk 的 hybrid 验收；库页 need 仍走 list | 与 KR 规格一致 |
| M7 | 单条 reindex | 对任一 item `POST /api/v1/library/items/{id}/reindex` | `index_status=ready` |
| M8 | 幂等启动 | 再重启一次 API | 启动无明显长时间卡死；ready 条目不因全量重嵌显著变慢 |

示例 curl（M3）：

```bash
curl -s -X POST http://127.0.0.1:8091/api/v1/library/retrieve \
  -H 'Content-Type: application/json' \
  -d '{"query":"验证码频控","biz_line_id":"<platform-uuid>","modes":["hybrid"]}'
```

### 7.3 手工 UI（`/library`）

| # | 路径 | 操作 | 期望 |
|---|------|------|------|
| U1 | 未提交不搜 | 选「平台」等业务线；缓慢输入「验」「验证」「验证码」 | 网络面板**无** retrieve；列表保持浏览态 |
| U2 | 回车提交 | 输入「验证码」后 Enter | 发起 retrieve；卡片出现「命中：…」行（种子回填后） |
| U3 | 按钮提交 | 改词为「频控」后点「搜索」 | 结果随 **committed** 更新，非输入过程中的中间态 |
| U4 | 清空 | 清空输入并提交（Enter 或按钮） | 回到浏览列表；无命中行依赖 |
| U5 | 切换库 | 有 committed 结果时切换到另一业务线 / all | draft+committed 清空；浏览该库 |
| U6 | 全部库 | group=all，提交「验证码」 | 多业务线合并去重，条数 ≤ cap |
| U7 | 历史需求 | group=need，提交关键词 | list+`q`，**不**走 hybrid retrieve |
| U8 | 设计系统 | group=design | 无搜索 retrieve；面板不变 |
| U9 | 降级 | 临时断 API 或强制 retrieve 失败 | toast「混合检索」；回退 list+`q`（committed） |
| U10 | 半截词对照 | 故意只输入「验」并 Enter | 可检索，但结果是「验」的语义；**不会**在未 Enter 时被半截刷新打扰 |

### 7.4 验收清单（人审勾选）

对应 KR 规格 §8 + 本设计增量：

| # | Check | 覆盖 |
|---|-------|------|
| 1 | 种子 published 业务条目启动后 `index_status=ready` 且有 chunk | M3, A1 |
| 2 | Need 投影不被本回填向量化 | A2, M6 |
| 3 | ready 条目重启不强制全量重嵌 | A3, M8 |
| 4 | 库页未提交不发起 retrieve | U1, A6 |
| 5 | 回车/按钮提交后命中摘要可见 | U2, U3, M3 |
| 6 | 清空提交回浏览；切库清空 committed | U4, U5 |
| 7 | need/design 行为不变 | U7, U8 |
| 8 | Cross-kb / NO_BIZ_LINE 红线仍在 | M5, A4 |
| 9 | pytest + web test + tsc 全绿 | A1–A7 |

---

## 8. 实现波次（微任务，仍人工 Pass）

| 微任务 | 内容 |
|--------|------|
| K.R.6a | `backfill_library_index` + lifespan + pytest A1–A3 |
| K.R.6b | 库页显式提交 UX + A6 + U 路径自测说明 |
| K.R.6c | 文档：更新 KR plan K.R.6、pipeline 链接、本 spec → Accepted；手工 M/U 勾选；停 · 人审 |

---

## 9. 文档联动

- 更新 [`../plans/2026-11-11-knowledge-retrieval-upgrade.md`](../plans/2026-11-11-knowledge-retrieval-upgrade.md) Task K.R.6 步骤与本设计对齐（非 ready 回填 + 显式搜索）。
- [`../plans/2026-11-05-pm-ai-workbench-p0-pipeline.md`](../plans/2026-11-05-pm-ai-workbench-p0-pipeline.md) Wave K.R 指向本收尾。
- KR 规格 §7「搜索提交」语义由本设计明确为**显式提交**（修正 debounce 实现偏差）。

---

## 10. 开放决策

无。回填范围、失败策略、搜索触发均已确认。
