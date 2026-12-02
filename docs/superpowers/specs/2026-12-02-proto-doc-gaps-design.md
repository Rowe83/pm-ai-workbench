# Proto-Doc+Gaps：定稿检查 + 文档草稿与缺口（W3）

- **状态**：Accepted（2026-12-02）
- **日期**：2026-12-02
- **父规格 / 程序计划**：[`../plans/2026-11-28-phase1-follow-on.md`](../plans/2026-11-28-phase1-follow-on.md) **W3**
- **差距专章**：[`2026-11-28-dsl-phase1-gap.md`](./2026-11-28-dsl-phase1-gap.md) §8.6 F09 / P.5
- **前置**：W1 Proto-Edit、W2 Proto-Ix-min（已完成）；Gen+ FrameTree；`proto_final` 门禁已存在
- **波次**：W3 Doc+Gaps；**本文件不含实现任务勾选表**
- **实现计划**：[`../plans/2026-12-02-proto-doc-gaps.md`](../plans/2026-12-02-proto-doc-gaps.md)

---

## 0. 波次位置

| 阶段 | 内容 | 本周期 |
|------|------|--------|
| Proto-Ix-min | interactions + 预览 | 已完成 |
| **Proto-Doc+Gaps** | 定稿 preflight + DocAgent 草稿 + gaps | **已完成（W3）** |
| Ver+Share | 钉版本 / Diff 雏形 | 否（W4） |
| Trace-light | 选中追溯 | 否（W5） |

### 0.1 已拍板

| 项 | 决定 |
|----|------|
| 门禁 | **分级**：error 硬拦定稿；warning 可过 |
| error 规则 | 失效 `bindElementId`；`navigate.pageId` 不存在 |
| warning 规则 | 有 `layoutIntent` 的页缺 `tree`；orphan（无 `docClauseId`）**> 0**（见下条修订） |
| orphan 修订（2026-12-02） | 生成稿暂无条款绑定能力；orphan **一律 warning（`ORPHAN_LOW`）**，不挡定稿。原 `ORPHAN_THRESHOLD` error（≥5）暂停，待 Trace-light 后再恢复硬拦 |
| 文档入口 | NeedChat `gen_doc` + 画布「生成需求文档」；长文 **SSE**，短稿可整包 JSON |
| DocAgent 输入 | Decision 摘要 + final `ProtoDocument` |
| DocAgent 输出 | Markdown 草稿 + `gaps[]` |
| 架构 | 检查逻辑在 BE 纯函数；FE 只展示 API 结果 |

---

## 1. 目标与非目标

### 1.1 目标

1. 定稿前 **preflight**：返回 `errors[]` / `warnings[]`；有 error 则 `finalize` 失败。
2. `finalize` 服务端再次执行同一套 preflight，不信任前端结果。
3. final 后 `gen_doc`：DocAgent 基于 Decision + proto 生成文档草稿与 `gaps[]`。
4. 成功后置 `Need.doc_ready=true`；chat 卡片与 `make?tab=doc` 可查看草稿与 gaps。

### 1.2 非目标

| 项 | 说明 |
|----|------|
| 绕过码 / 管理员强制定稿 | 不做；修完再定稿 |
| 完美条款对齐、人工冲突合并 | 只列 gaps，不自动合并 |
| 独立文档编辑器、文档多版本、Diff | 后置（W4 及以后） |
| 钉版本 / 分享快照 | 不做（W4） |
| 选中追溯 / 反查结论 | 不做（W5） |
| 真实 LLM 质量评估 | 不在本波验收内 |

---

## 2. 架构

```text
Explore 画布
  → GET .../proto/preflight（当前 document）
       → proto_preflight 纯函数 → { ok, errors[], warnings[] }
  → 定稿按钮旁展示结果；有 error 时禁用定稿

定稿
  → POST .../proto/finalize
       → 服务端再跑 preflight
       → 有 error → 400 PROTO_PREFLIGHT_FAILED（体内含 issues），不落库
       → 无 error → 置 final（warning 原样保留，供文档阶段查看）

Final 后
  → NeedChat gen_doc / 画布「生成需求文档」
  → DocAgent（经 AiGatewayAdapter；提示词在 services/ai_engine/prompts/doc_*.yaml）
       输入：Decision 摘要 + ProtoDocument
       输出：markdown 草稿 + gaps[]
  → 长文：SSE（对齐 Think 流式）；短稿：JSON 整包
  → 落库：Need.doc_ready = true；正文与 gaps 持久化（见 §3.4）
  → UI：NeedChat 卡片 + make?tab=doc
```

| 单元 | 职责 |
|------|------|
| `api/app/services/proto_preflight.py`（新） | 纯函数：document → PreflightResult |
| `api/app/services/proto_service.py` | `finalize_proto` 调用 preflight；无 error 才落 final |
| `api/app/api/v1/protos.py` | `GET .../proto/preflight`；finalize 错误映射 |
| `api/app/agents/doc_agent.py`（新） | DocAgent：组 prompt、调用 gateway、解析结构化结果、SSE 分段 |
| `services/ai_engine/prompts/doc_draft.yaml`（新） | DocAgent 提示词模板 |
| `api/app/services/need_messages.py` | `gen_doc` 替换 stub，要求 `proto_final` |
| FE：画布定稿区、`make?tab=doc` | 展示 preflight；消费文档与 gaps |

---

## 3. 数据模型

### 3.1 PreflightIssue

```text
severity: "error" | "warning"
code: string          # 见 3.2
message: string       # 中文，给 PM 看
ref?: {
  pageId?: string
  elementId?: string
  nodeId?: string
}
```

### 3.2 规则与 code

| code | severity | 条件 |
|------|----------|------|
| `BIND_INVALID` | error | 树节点 `bindElementId` 指向不存在的元素，或元素不在该页 |
| `NAV_TARGET_MISSING` | error | `interactions[].actions` 中 `navigate.pageId` 不在 `pages` |
| `ORPHAN_LOW` | warning | 无 `docClauseId` 的元素数 **> 0**（临时：不发 `ORPHAN_THRESHOLD` error） |
| `ORPHAN_THRESHOLD` | （暂停） | 原计划 ≥5 为 error；Trace-light 前不产出 |
| `TREE_MISSING` | warning | 文档声明了 `layoutIntent`，且某页无 `tree` |

- `ok = errors.length === 0`
- 同一规则可对多个实例产出多条 issue；`ORPHAN_*` 只产出一条汇总 issue（`ref` 可为空）。

### 3.3 API

| 方法 | 路径 | 行为 |
|------|------|------|
| GET | `/api/v1/needs/{need_id}/proto/preflight` | 返回 `{ ok, errors, warnings }`；不改库 |
| POST | `/api/v1/needs/{need_id}/proto/finalize` | 先 preflight；有 error → **400** `PROTO_PREFLIGHT_FAILED`，body 含 `errors` / `warnings`；无 error → 原行为 |
| POST | `gen_doc`（NeedChat command） | 要求 `proto_final`；否则拒绝（错误码沿用 NeedChat 既有风格） |

- 已 final 再次 finalize：保持现有幂等行为（不重复跑 preflight 落库）。
- `PROTO_FINAL` 403 不变。

### 3.4 文档与 gaps 落库（本波最小）

- `Need.doc_ready`：置 `true`。
- 文档正文 + `gaps[]`：**单行存储**（建议 JSON 字段挂在 Need 或 NeedChat meta，计划阶段二选一并锁定）；**不做**多版本文档表。
- 重复 gen_doc：覆盖当前草稿（本波不保留历史）。

### 3.5 Gap（DocAgent 产出，区别于 preflight）

```text
{ code: string, message: string, ref?: { pageId?, elementId?, decisionItemId? } }
```

示例 code：`MISSING_ACCEPTANCE`、`UNCLEAR_SCOPE`、`NO_DECISION_LINK`（最终枚举在实现计划中锁定）。

### 3.6 AI 输出结构

- DocAgent 返回 Pydantic 模型：`{ markdown: string, gaps: Gap[] }`。
- JSON 解析失败：自动 self-correction 重试 1 次；仍失败 → 降级：返回 `markdown` 为空、`gaps` 含一条 `GENERATION_FAILED`，并不置 `doc_ready`。

---

## 4. 错误与降级

| 情况 | 行为 |
|------|------|
| preflight 有 error | finalize 400 `PROTO_PREFLIGHT_FAILED`；不改 `proto_final` |
| 仅 warning | finalize 成功 |
| gen_doc 非 final | 拒绝，不调用 LLM |
| LLM 超时 / 限流 | 按 gateway 重试策略；最终失败 → 不置 `doc_ready`，chat 显示错误卡 |
| JSON 解析失败 | self-correction 1 次 → 降级见 3.6 |
| Decision 为空 | 仍可生成，但 `gaps` 必含 `NO_DECISION_LINK` |

---

## 5. 测试与验收

### 5.1 自动化

| 层 | 内容 |
|----|------|
| pytest `proto_preflight` | 每条规则正反例；orphan 边界 4 / 5；warning 不挡 |
| pytest finalize | error → 400 且 `proto_final` 不变；仅 warning → 成功 |
| pytest gen_doc | 非 final 拒绝；final 后 mock gateway 返回固定 JSON → `doc_ready=true` |
| pytest DocAgent | Pydantic 校验；解析失败重试与降级路径 |
| Vitest（可选） | preflight 结果 → 文案映射（若新增 ≤1 组件） |

### 5.2 验收

| ID | 标准 |
|----|------|
| D1 | 定稿前可见 preflight；error 时 finalize 失败，warning 不挡 |
| D2 | final 后可生成文档，正文与 gaps 可见 |
| D3 | 非 final 调用 gen_doc 被拒 |
| D4 | W1 / W2 / Gen+ 既有 pytest 与 tsc 无回归 |

### 5.3 人工冒烟

造 orphan ≥5 → 定稿被挡 → 补 `docClauseId` → 定稿成功 → 生成文档 → 查看 gaps。

---

## 6. 与现有文档关系

| 文档 | 关系 |
|------|------|
| follow-on W3 | 本文件为 W3 切片规格 |
| gap F09 / P.5 | 本规格的功能源 |
| P.4 finalize 规格 | 扩展 finalize 前置检查；不改变 final 语义 |
| Proto-Ix-min | `NAV_TARGET_MISSING` 依赖 interactions 结构 |
| Proto-Edit | 无直接依赖 |

---

## 7. Spec self-review

| 检查 | 结果 |
|------|------|
| 无实现任务勾选表 | 通过 |
| 门禁分级与阈值与决策一致（error: ≥5 orphan；warning: 缺 tree / 1–4 orphan） | 通过 |
| preflight 与 DocAgent 边界清晰 | 通过 |
| 无绕过码、无多版本文档 | 通过 |
| 验收可测 | 通过 |
| 开放项 | 落库字段位置（3.4）、gaps code 枚举（3.5）— 实现计划阶段锁定 |

---

## 8. 下一步

1. 审阅本文件 → **Accepted**
2. `writing-plans` → Proto-Doc+Gaps 实现计划
3. Subagent-Driven + Pass 实现 W3
4. 收口后开 W4 Ver+Share 切片规格
