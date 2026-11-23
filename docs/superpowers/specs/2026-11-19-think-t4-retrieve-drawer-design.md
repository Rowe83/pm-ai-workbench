# 聊需求 T4：retrieve 抽屉 + 本轮注入（/think）

- **状态**：Accepted（2026-11-20）
- **日期**：2026-11-19
- **父规格**：[`2026-11-05-pm-ai-workbench-pipeline-design.md`](./2026-11-05-pm-ai-workbench-pipeline-design.md)；知识库 [`2026-11-05-knowledge-library-design.md`](./2026-11-05-knowledge-library-design.md) §检索鉴权
- **前置**：T1 Thread API、T2 ThinkAgent SSE、T3 attach-need、T3.b Decision delta（均已落地）；`POST /library/retrieve`（Wave K）已就绪
- **关联**：T2 明确「不注入 library chunks」由本文件补齐；P.8 Think/Doc 注入之 **Think 侧**
- **波次**：Wave T；**本文件仅 T4**
- **实现计划**：[`../plans/2026-11-19-think-t4-retrieve-drawer.md`](../plans/2026-11-19-think-t4-retrieve-drawer.md)

---

## 0. 波次位置

| 阶段 | 内容 | 本周期 |
|------|------|--------|
| T1–T3.b | Thread / SSE / attach-need / Decision delta | 已完成 |
| **T4** | `/think` 引用来源抽屉 + 勾选 chunk 注入本轮 ThinkAgent | **是**（本文件） |
| P.8 余量 | DocAgent 等其它调用方注入 | 否 |

---

## 1. 目标与非目标

### 1.1 目标

1. `/think` 右侧「引用来源」：独立搜索框显式提交 → `POST /library/retrieve` → 勾选列表（默认全选）。
2. 发消息时可选带上勾选的 `chunk_ids`；后端校验语料后注入 ThinkAgent，并写 `RetrievalLog`。
3. 未勾选 / 空 `chunk_ids`：行为与 T2/T3.b 一致（纯聊，不注入）。

### 1.2 非目标

| 项 | 说明 |
|----|------|
| 发送时服务端兜底 auto-retrieve | 禁止；与「显式提交检索」冲突 |
| Need `Citation` 表 / 跨轮引用篮 | 后续；本轮只 RetrievalLog |
| DocAgent 注入 | P.8 另开 |
| 改「分支」占位区 | 不动 |
| 密级驱动模型路由 | P0.5 |
| 边打字边 retrieve | 禁止（对齐 KR6） |

### 1.3 已拍板

| 项 | 决定 |
|----|------|
| 范围 | 抽屉展示 **+** 可控注入（Approach A） |
| 检索触发 | 抽屉内显式「检索」/ Enter；**不**发聊天 |
| Query 来源 | 抽屉**独立**搜索框（与 composer 解耦） |
| 勾选 | 命中后默认全选；可取消；发送以当前勾选为准 |
| 语料 | 有 `thread.need_id` → `need_id`；否则抽屉**单选**业务线（默认列表第一条）作 `biz_line_id`；都无 → 空态不检索 |
| 挂需求业务线 | 「生成需求」必选一条（默认=抽屉当前选中）；`attach-need` 传 `biz_code` 写入 `Need.biz_line_id`（T4.2b） |
| 注入架构 | FE 预览 + `chunk_ids`；BE **只加载这些 chunk** 并校验语料，不二次 retrieve |
| UI 布局 | 紧凑勾选列表（布局 A） |
| 持久引用 | 不写 Citation；不维护会话级引用篮 |

---

## 2. 架构

```text
[抽屉搜索] --submit--> POST /library/retrieve
                        (need_id | default biz_line_id, top_k=8, hybrid, include_public=true)
                           → hits[] 展示 + 默认全选

[composer 发送] ------> POST /threads/{id}/messages
                        { content, chunk_ids?: UUID[], retrieve_query?: string }
                           → 校验 chunk ∈ 当前语料
                           → 加载 chunk 正文 → ThinkAgent 注入
                           → RetrievalLog(hit_ids=chunk_ids, …)
                           → 既有 SSE：meta / token* / done / (proposal?) / error
```

| 单元 | 职责 |
|------|------|
| `AsidePanel`（引用来源） | 搜索提交、勾选态、语料角标、空态 |
| think client | `postThreadMessage` 增加 `chunk_ids` / 可选 `retrieve_query` |
| `ThreadMessageCreate` | 扩展可选字段 |
| chunk load + corpus assert | 按 id 取 `LibraryChunk`，`assert` 所属 item 在 need/biz∪public |
| `ThinkAgent.build_messages` | 在 system 与 history 之间（或紧挨 user 前）插入一条 `role=system`（或专用）资料段 |
| RetrievalLog | 注入成功时写一条；`thread_id` 填本线程 |

复用：现有 `retrieve()` / `assert_hits_in_corpus` / `fetchBizLines` / library client `retrieveLibrary`。

---

## 3. API / 契约

### 3.1 `POST /library/retrieve`（不变）

抽屉直接调用现有接口。请求须带 `need_id` **或** `biz_line_id`。

### 3.2 `POST /threads/{id}/messages`（扩展）

`ThreadMessageCreate`：

| 字段 | 类型 | 说明 |
|------|------|------|
| `content` | string | 必填；空 → `EMPTY_CONTENT`（既有） |
| `chunk_ids` | `UUID[]` 可选 | 本轮要注入的 **LibraryChunk.id**；缺省或 `[]` = 不注入 |
| `retrieve_query` | string 可选 | 仅审计：写入 RetrievalLog.query；缺省且有 chunk_ids 时用字面量 `selected_chunks` |

错误：

| detail | 何时 |
|--------|------|
| `CHUNK_OUT_OF_CORPUS` | 任一 id 不存在、非 chunk、或不属于当前语料（need∪public 或 biz∪public） |
| （既有） | 空 content 等 |

**拒绝策略**：任一非法 id → **整轮 4xx**，不开启 SSE、不静默丢弃。语料解析与抽屉一致：`thread.need_id` 优先，否则请求**不**另传 biz——服务端用与 FE 相同规则解析默认 biz（见 §4）；若仍无 biz → 有 `chunk_ids` 时 400 `NO_BIZ_LINE`。

SSE 事件形状**不变**（T2/T3.b）。

### 3.3 注入进模型

- 将勾选 chunk 格式化为固定模板（title / heading_path / content 截断上限，实现计划定具体字数，建议单 chunk ≤2k 字、合计 ≤8k 字）。
- 提示词文件可增补「资料」使用说明（`services/ai_engine/prompts/`，禁止硬编码长文到业务逻辑）；T2 system 主体保持可加短附录。
- **不**把资料写进 `thread_messages` 用户行（避免历史膨胀）；仅本轮 gateway 请求携带。

---

## 4. 语料与默认业务线

1. `thread.need_id` 存在 → retrieve / 校验均用该 need（need 无 `biz_line_id` → `NO_BIZ_LINE`）。
2. 否则 FE：抽屉单选业务线（`fetchBizLines()` 列表，默认第一条）；检索传所选 `biz_line_id`。
3. 「生成需求」必选 `biz_code` → `Need.biz_line_id`；缺省 / 未知 → `BIZ_CODE_REQUIRED` / `UNKNOWN_BIZ_CODE`。
4. 业务线列表为空 → 抽屉「无可用业务线，无法检索。」；无法挂需求。
5. 未挂需求时的 inject 语料（T4.3）：发送须使校验语料与抽屉所选线一致（传 `biz_line_id` 或由 `chunk_ids` 推导）；避免仍按「列表第一条」误杀跨线勾选。

---

## 5. 前端 UI（布局 A）

保留「结论」卡与「分支」占位。

**引用来源**：

- 未挂：业务线 `<select>`（单选，默认第一条）；已挂：只读「已挂需求」（retrieve 走 `need_id`）。
- 搜索行：input +「检索」；Enter = 提交检索（不发消息）。
- 未提交检索空态：「输入关键词检索知识库；勾选后随下一条消息注入。」
- 命中列表：checkbox · title · 密级 Chip · snippet；默认全选；顶栏「已选 n / m · 发送时注入」。
- 新一次检索**覆盖**列表与勾选。
- 发送成功后勾选**保留**（便于连续追问）；用户可改后再发。
- retrieve 失败：toast；保留上次列表与勾选。

`AsidePanel` props 扩展：至少 `needId`、`bizLineId` / `bizLineName`、勾选变更回调或受控 `selectedChunkIds`；`think-workspace` 发消息时读勾选 ids + 上次 committed query。

单文件行数：`aside-panel` / hooks 拆分，遵守 ≤500 行。

---

## 6. 错误与降级

| 情况 | 行为 |
|------|------|
| 无 biz / 无 need.biz | 抽屉空态；不调用 retrieve |
| retrieve 失败 | toast；保留上次勾选 |
| `CHUNK_OUT_OF_CORPUS` / `NO_BIZ_LINE`（发送） | 4xx；前端 toast；composer 内容可保留 |
| 空 `chunk_ids` | 正常 SSE，不注入、不写「选中注入」类 RetrievalLog（抽屉自己的 retrieve 仍可能已写 log——既有 retrieve 行为） |

说明：抽屉 `POST /library/retrieve` 本身已写 RetrievalLog；发送注入再写一条（`mode` 可用 `keyword` 或现有枚举中最贴近的值，或扩展 `selected`——若枚举不宜扩，用既有 mode + `effective_corpus_desc` 注明 `source=chunk_ids`）。实现计划选定一种，单测锁住。

---

## 7. 测试与验收

### 7.1 API

- 合法 `chunk_ids` → 流式成功；gateway 收到的 messages 含资料段；`RetrievalLog` 有本 `thread_id` 与 hit_ids。
- 省略 / `[]` → 与改造前一致，messages 无资料段。
- 串库或不存在 id → `CHUNK_OUT_OF_CORPUS`，无 assistant 落库。
- 无 biz 且带 `chunk_ids` → `NO_BIZ_LINE`。

### 7.2 Web

- 未点检索：不调用 `retrieveLibrary`。
- 提交检索后出现勾选行；取消一条后发送 body 不含该 id。
- 无业务线：展示空态文案。

### 7.3 人工冒烟

| # | 步骤 | 期望 |
|---|------|------|
| M1 | 有种子语料；抽屉搜已知词 → 检索 | 命中且默认勾选 |
| M2 | 取消一条 → 发送相关问题 | 回复倾向勾选内容；网络可见 `chunk_ids` |
| M3 | 清空勾选 → 再发送 | 可聊；body 无或空 `chunk_ids` |
| M4 | 未挂需求、有默认 biz | 角标为默认线；检索可用 |
| M5 | 伪造串库 chunk id 发送 | toast / 4xx，无半截 SSE |

---

## 8. 微任务切分（计划预告）

| ID | 内容 |
|----|------|
| T4.1 | BE：`ThreadMessageCreate` + chunk 加载/校验 + ThinkAgent 注入 + RetrievalLog + pytest |
| T4.2 | Web：引用来源抽屉（检索 + 勾选）+ client/类型 |
| T4.3 | workspace 接线 + 冒烟表 |

人工门禁：每微任务 Pass 后再下一项。

---

## 9. 自检（写稿时）

- [x] 无 TBD/TODO 占位需求
- [x] 与「显式检索 / 不兜底 auto-retrieve」一致
- [x] 不写 Citation、不动分支区
- [x] SSE 事件集不扩展（仅 request body 扩展）
