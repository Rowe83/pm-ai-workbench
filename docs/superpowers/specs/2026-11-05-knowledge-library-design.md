# 知识库详细设计

- **状态**：Draft（待人工确认）
- **日期**：2026-11-05
- **父规格**：[`2026-11-05-pm-ai-workbench-pipeline-design.md`](./2026-11-05-pm-ai-workbench-pipeline-design.md)
- **产品依据**：[`../../需求设计.md`](../../需求设计.md) §3.4、§4.9；原型 `#/library`
- **关联**：[`2026-11-05-proto-canvas-design.md`](./2026-11-05-proto-canvas-design.md)（设计系统公共库）；实现计划 **Wave K**（次序 2）
- **废止对照**：旧「业务线条多标签 + 知识必打标」模型不再作为主组织方式；改为 **一业务线一库**
- **P0 优先级**：工作台 UI（次序 1）完成后，**本详设 §8 P0 列作为次序 2 完整交付**（先于其它流水线 Agent）

---

## 1. 目标与原则

### 1.1 目标

按业务线组织可检索、可引用的知识资产，为聊需求引用来源、结论依据、文档生成与影响面检查提供 **受控语料**；密级可展示（P0）并在后续驱动模型路由（P0.5）。

### 1.2 原则（与原型约定一致）

1. **按业务线建库，不按来源建库**：来源（飞书 / 上传 / 网页）只是条目上的小标签；找资料按「哪条产品线」而不是「当初从哪进来」。
2. **公共库跨线共用**：设计系统、历史需求（聚合视图）不属于单一业务线，但检索时可并入有效语料。
3. **检索按库鉴权**：用户只能检索有权业务线 ∪ 公共；Agent 检索强制 `need.biz_line ∪ public`，禁止静默串库。
4. **归档需求自动归库**：已归档 Need 作为「历史决策」类条目出现在对应业务线库 / 「历史需求」公共视图，可被新需求引用。
5. **陈旧可见**：源更新则 `stale`，提示依赖结论可能失效；支持重算引用。
6. **密级默认 L2**：无法判定时 L2；L3 展示红 Chip，文案「仅可用于私有模型」（执法 P0.5）。

---

## 2. 信息架构与 UI

路由：`/library`；可选深链 `/library?kb=<biz_code|all|design|need>&type=<type>&q=`。

```text
┌─ page-head ──────────────────────────────────────────────┐
│ 面包屑 · 标题（全部 / 某业务线 / 设计系统 / 历史需求）        │
│ [上传文件] [＋ 接入]                                       │
├──────────── lib-layout ──────────────────────────────────┤
│ 左：知识库导航          │ 右：内容区                        │
│  · 全部知识库 (n)       │  · 库元信息（负责人 / 描述 / 条数） │
│  · 业务线 · N           │  · 搜索框（库内 / 粘贴找出处）      │
│      集约化 / 增值…     │  · 类型 chip 栏                   │
│  · 公共库               │  · 结果列表（条目卡）              │
│      设计系统           │    或 设计系统面板（design）        │
│      历史需求           │                                    │
│  · 连接器状态条         │                                    │
└─────────────────────────┴────────────────────────────────────┘
```

### 2.1 左导航

| 项 | `kb` | 说明 |
|----|------|------|
| 全部知识库 | `all` | 现用资料在前，归档需求条目排后；条数 = 资料 ∪ 归档投影 |
| 业务线项 | `biz_line.code` | 只含该线资料 + 该线归档需求投影 |
| 设计系统 | `design` | 右栏切 `DesignSystemPanel`（色板/字体/Token/组件/规则） |
| 历史需求 | `need` | 全部已归档需求列表（按交付时间） |

「＋」新建知识库：P0 可打开 Sheet 说明「联系管理员启停业务线」或写 `biz_lines` 配置接口（管理员）；不现场发明新 code。

### 2.2 类型筛选

| code | 展示 |
|------|------|
| `clause` | 业务条款 |
| `metric` | 指标口径 |
| `comp` | 竞品事实 |
| `user` | 用户证据 |
| `decision` | 历史决策 |

类型 chip 显示当前库内计数；计数为 0 时不可点（`zero` 态，对齐原型）。

### 2.3 条目卡字段

**普通资料 `LibraryItem`：**

- 标题、类型 chip、（全部视图下）业务线 chip、密级 Chip（L3 红色）、来源 · 时间
- 摘要 `snippet`（可含高亮 mark）
- stale 条：警告文案 +「重算」
- 底栏：被引用次数、负责人、跳原文、查看引用；（L3）「仅可用于私有模型」

**历史需求投影 `NeedAsLibraryItem`：**

- 标题链到 `/make/:id`；类型固定「历史决策」
- 摘要：版本 · 屏数 · 结论条数 · 文档规模
- 操作：打开需求、看当时结论；标注「可被新需求引用」

### 2.4 空态

- 业务线无资料：「把飞书空间挂进来或上传；归档需求会自动落到这里」+ 接入按钮
- 搜索无命中：换词或切回全部类型

---

## 3. 领域模型

### 3.1 BizLine（库）

```text
BizLine
  id: UUID
  code: string              # intensive, app, platform…
  name: string              # 集约化、华彩人生APP…
  description?: string
  owner_user_id?: UUID
  status: active | disabled
  kind: business            # 业务线库
  sort_order: int
```

种子名单与原型对齐（可配置增删启停），至少包含：

| code | name |
|------|------|
| `intensive` | 集约化 |
| `value_added` | 增值产品 |
| `service_system` | 服务体系 |
| `marketing` | 营销获客 |
| `financial_product` | 金融产品 |
| `fund_advisory` | 基金投顾 |
| `advisory_team` | 投顾管理 |
| `main_app` | 华彩人生APP（或 `app`） |
| `employee` | 员工端 |
| `platform` | 平台 |

另：`PublicSpace` 逻辑库（非 BizLine 行亦可）：

| code | name | 内容 |
|------|------|------|
| `design` | 设计系统 | DesignSystem 实体 + 可选条款 |
| `need` | 历史需求 | 归档 Need 投影（只读聚合） |

### 3.2 LibraryItem

```text
LibraryItem
  id: UUID
  biz_line_id: UUID | null     # null 仅当 scope=public 且挂在 design 等
  scope: biz | public
  public_space?: design | need | general
  type: clause | metric | comp | user | decision
  title: string
  source_kind: feishu | upload | web | system
  source_uri?: string          # 跳原文
  level: L1 | L2 | L3 | L4     # 默认 L2
  status: draft | published | archived
  snippet: string              # 列表摘要
  body_ref?: string            # 对象存储 key / 全文表 FK
  stale: bool
  stale_note?: string
  source_updated_at?: datetime
  ref_count: int               # 可缓存，重算刷新
  created_at, updated_at
  created_by?
```

全文：P0 可用 `body_text` 列或 S3 对象；列表不回全文。

### 3.3 引用关系 Citation

```text
Citation
  id
  library_item_id
  consumer_type: thread | decision | doc_clause | need
  consumer_id: string
  created_at
```

- 「查看引用」：列出 consumer，可跳对话 / 结论 / 文档
- 「重算」：扫描 Citation + 可选失效标记；更新 `ref_count`；若源 `source_updated_at` > 引用方 `anchored_at` 则保持/置 `stale`

### 3.4 DesignSystem（公共库 · 设计系统）

见画布详设 §11；知识库页 `kb=design` 展示同一实体（单例或按 ver）。

### 3.5 归档需求投影

```text
NeedAsLibraryItem (视图，非独立表亦可)
  id: "need:" + need_id
  kind: need
  need_id, title, biz_line_id
  type: decision
  time: archived_at
  snip: from archive meta
  refs: Citation count where consumer references this need
  level: L2（或继承）
```

归档时：`Need.archived=true` → 自动出现在该业务线库与 `need` 公共视图；**不**复制全文到 LibraryItem，除非产品要求「固化快照」（P0 用投影即可）。

### 3.6 RetrievalLog

```text
RetrievalLog
  id, at, actor_user_id?
  query, need_id?, thread_id?
  biz_line_id?, effective_corpus_desc
  hit_ids: UUID[]
  mode: keyword | paste | vector
```

---

## 4. 检索与鉴权

### 4.1 有效语料（Agent / 生成）

```text
effectiveCorpus(need) =
  published LibraryItem where
    (scope == public AND public_space in (design, general, …))
    OR (biz_line_id == need.biz_line_id)
  ∪ NeedAsLibraryItem where need.biz_line_id == need.biz_line_id AND archived
  # 「历史需求」跨线是否进入语料：P0 默认仅同业务线归档；
  # 用户在 UI 显式「引用」其它线历史需求时，按单条授权写入 Citation，不扩大静默召回

assert every hit ∈ effectiveCorpus
forbid cross-biz silent recall
```

无 `biz_line_id` 的 Need：禁止检索驱动生成，返回 `NO_BIZ_LINE`。

### 4.2 UI 浏览语料

```text
userVisibleKBs = biz_lines where UserBizLineGrant
browse(kb, type, q):
  if kb == all: items in userVisibleKBs ∪ public projections
  if kb == biz: require grant(biz); filter biz_line_id
  if kb == design | need: public spaces（need 列表仍按 grant 过滤可见归档）
```

P0 开发态：可默认当前用户拥有全部 active 业务线；仍实现过滤函数便于单测串料。

### 4.3 检索模式（P0）

| 模式 | 行为 |
|------|------|
| 关键词 | `title` / `snippet` / `body_text` ILIKE；类型与库过滤 |
| 粘贴找出处 | 长文本截断后关键词 + 简单分句匹配（stub 可返回固定命中）；P0.5 上 embedding |
| 向量 | pgvector 后挂；不阻塞 P0 |

### 4.4 密级与模型（策略表）

| level | 展示 | P0 | P0.5 |
|-------|------|----|------|
| L1 | 默认可不打 Chip | 可进任意 stub/live | 任意已接入 |
| L2 | 可选 Chip | 默认可检索 | 白名单供应商 |
| L3 | 红 Chip | **可检索展示**；生成上下文若含 L3 → 日志警告，live 云端可拒（配置开关，默认 warn） | **强制**仅私有模型 |
| L4 | Chip | 同 L3 更严；P0 少种子 | 先脱敏再送模 |

无法判定入库：默认 `L2`。

---

## 5. 与流水线的衔接

| 触点 | 行为 |
|------|------|
| 聊需求抽屉 · 引用来源 | 展示带密级 Chip 的 LibraryItem；点击跳 `/library` 或原文 |
| ThinkAgent / DocAgent | `retrieve(query, need)` → chunks 注入 Prompt；写 RetrievalLog |
| Decision.sources | `{ library_item_id?, title, level }` |
| 影响面检查（P0.5） | 检索历史需求 / 条款 / 埋点字典 |
| 画布 · 来源 Tab | 设计系统卡片来自 `design` 公共库 |
| 分享 / MCP（后置） | 知识库检索只读 API |
| 飞书侧入口「问知识库」 | P0.5；P0 UI 可占位 |

引用写入：用户「采纳依据」或 Agent 标注 `source_ids` 时创建 `Citation`。

---

## 6. 摄入与连接器

### 6.1 P0

| 能力 | 要求 |
|------|------|
| 种子数据 | 每业务线 ≥0，演示线 ≥2～3 条 published |
| 上传文件 | Sheet → 存对象 + 建 draft/published Item（文本可抽则抽 snippet） |
| 手动新建 | 可选：标题/类型/密级/正文 |
| 飞书接入按钮 | 打开说明 / 设置连接器占位；**不**真同步 |
| 连接器状态条 | 读配置 stub：`ok | degraded` + last_sync 文案 |

### 6.2 P0.5 / P1

- 飞书私有化：轮询间隔、同步范围、权限模式（用户身份代理 vs 应用+ACL）
- 源更新检测 → `stale=true` + note
- MCP：`library.search` 只读

权限模式（设置详设后置，此处约束检索）：

- **用户身份代理（推荐）**：retrieve 以用户 token 可见文档为准 ∩ 业务线库
- **应用身份 + ACL**：应用拉全量后按文档 ACL 过滤

---

## 7. API 契约

前缀 `/api/v1`。

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/biz-lines` | 启用业务线（库列表） |
| GET | `/library/nav` | 导航：all 计数、各 biz 计数、common |
| GET | `/library/items` | `kb`, `type`, `q`, `page`；含 need 投影开关 |
| GET | `/library/items/{id}` | 详情（含 body 权限校验） |
| POST | `/library/items` | 上传/手建（multipart 或 JSON） |
| PATCH | `/library/items/{id}` | 元数据、发布状态 |
| POST | `/library/items/{id}/recalc-refs` | 重算引用 |
| GET | `/library/items/{id}/citations` | 查看引用 |
| POST | `/library/retrieve` | Agent/服务用；**强制** need_id 或 biz_line_id；返回 hits + 写日志 |
| GET | `/library/design-system` | 当前 DS |
| GET | `/library/connector-status` | 飞书等状态 stub |

错误码：`NO_BIZ_LINE`、`KB_FORBIDDEN`、`ITEM_NOT_PUBLISHED`、`CROSS_KB_DENIED`。

`POST /library/retrieve` 请求示例：

```json
{
  "need_id": "…",
  "query": "验证码频控",
  "top_k": 8,
  "modes": ["keyword"]
}
```

响应 hits 必须全部通过 §4.1；单测构造跨线条目断言不出现。

---

## 8. 能力分期

> **Wave K「知识库完整功能」**：下表 **P0 列须全部做完并验收**（含 API + UI 接线）。  
> `Agent 注入 retrieve` 可在次序 3 与 Think/Doc 接线时完成，但 retrieve API 与单测须在 Wave K 就绪。

| 能力 | P0（Wave K 完整交付） | P0.5+ |
|------|----------------------|-------|
| 左导航：全部 / 业务线 / 设计系统 / 历史需求 | ✓ | |
| 类型筛选 + 库内搜索 | ✓（含粘贴长文本的基础关键词匹配） | 语义找出处 |
| 条目卡、密级 Chip、引用计数 | ✓ | |
| stale 展示 + 重算 API | ✓（可手动标 stale） | 源同步自动 stale |
| 上传 / 手建条目 | ✓ | |
| 检索过滤 + RetrievalLog | ✓ 关键词 | 向量 RAG |
| Agent 注入 retrieve | API 就绪；调用方在次序 3 | 影响面全量 |
| 用户×业务线授权 | 开发态全开 + 测串料 | 真实 RBAC |
| L3 模型路由执法 | 字段 + 警告 | 强制私有 |
| 飞书真连接 / 轮询 | 状态 stub | ✓ |
| 新建业务线库 | 配置/管理员 | 自助向导 |
| MCP 只读检索 | — | ✓ |

---

## 9. 前端组件拆分

```text
components/library/
  library-page.tsx           # 布局
  kb-nav.tsx                 # 左导航 + 连接器条
  kb-meta-bar.tsx
  type-filter-bar.tsx
  library-search.tsx
  library-item-card.tsx
  need-history-card.tsx
  design-system-panel.tsx    # 可与 proto-canvas 共用
  upload-sheet.tsx
  citations-sheet.tsx
lib/library/
  types.ts
  filters.ts
```

---

## 10. 测试要点

1. `retrieve(need_A)` 不含业务线 B 的非 public 条目。  
2. `kb=all` 对无授权业务线条目不可见（授权开启时）。  
3. 归档 Need 出现在对应 biz 与 `need` 视图；未归档不出现。  
4. L3 条目列表有红 Chip；retrieve 命中写入 log。  
5. stale 条目 recalc 更新 `ref_count`。  
6. 无 biz_line 的 need 调 retrieve → `NO_BIZ_LINE`。  
7. 类型 chip 计数与列表一致；零计数不可点。  
8. 设计系统页与画布 DS 同源。

---

## 11. 开放决策（默认）

| 项 | 默认 |
|----|------|
| 组织模型 | 一业务线一库 + 公共（design/need） |
| 跨线静默召回 | 禁止 |
| 跨线显式引用 | 允许单条 Citation，不扩大语料 |
| 归档呈现 | 投影，不强制复制 LibraryItem |
| 检索 P0 | 关键词 + 元数据；向量后挂 |
| 密级执法 | P0 展示；L3 云端默认 warn（可配 deny） |
| 飞书 | P0 stub；P0.5 真连 |

---

## 12. 与旧标签模型差异

| 旧（2026-10-29） | 新 |
|------------------|-----|
| 知识多标签；需求多选标签过滤 | Need 单属业务线库；库 = BizLine |
| `public ∪ selectedTags` | `public ∪ need.biz_line` |
| 无「历史需求」公共视图 | 归档投影 + `need` 库 |
| 按来源心智残留 | 来源降级为字段 |

实现时以本文为准；旧计划 T4.* 标签检索逻辑勿照搬。
