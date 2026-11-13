# 知识库检索升级设计（切片 · 向量 · 混合检索 · Rerank）

- **状态**：Accepted（2026-11-11）
- **实现计划**：[`../plans/2026-11-11-knowledge-retrieval-upgrade.md`](../plans/2026-11-11-knowledge-retrieval-upgrade.md)
- **日期**：2026-11-11
- **父规格**：[`2026-11-05-knowledge-library-design.md`](./2026-11-05-knowledge-library-design.md)
- **参考愿景**：[`../../knowledge-database.md`](../../knowledge-database.md)（五模块全景；本轮只落地「解析切片 + 混合检索」内核，并接线库页搜索）
- **实现波次建议**：Wave K.R（Knowledge Retrieval），在现有 Wave K P0 骨架之上增量，不重做库导航 / CRUD / 鉴权模型

---

## 1. 目标与非目标

### 1.1 目标

在**不替换**现有「一业务线一库 + LibraryItem + 鉴权语料」的前提下，补齐企业级知识库的检索内核：

1. 对已发布条目做**标题树 + Markdown 块级切块**，写入 `library_chunks`
2. 经 `AiGatewayAdapter` 统一出站：`embed` / `rerank`（live + stub）
3. `POST /library/retrieve` 升级为默认 **hybrid**（关键词 ∪ 向量 → RRF → Rerank）
4. 库页搜索改为 hybrid 结果：条目卡 + **命中切片摘要**

### 1.2 非目标（本轮不做）

| 项 | 归属 |
|----|------|
| 飞书 / Confluence 真同步 | 接入层后续波次 |
| PDF / Word 富解析（unstructured 等） | 解析层后续；本轮仅 md/txt/`body_text` |
| 文档版本 Diff | 治理后续 |
| Chat with KB 侧栏 | 消费层后续 |
| Think / Doc Agent 自动注入 retrieve | 流水线 P.8 |
| 独立 `kb_documents` 双轨模型 | 拒绝本轮引入；见 §2 映射 |
| 新建业务线向导 / 真 RBAC | 已有开发态全开；不变 |

### 1.3 原则

1. **Sole egress**：embed / rerank /（已有）chat 只经 `AiGatewayAdapter`；Key 不下发前端。
2. **鉴权不变**：Agent/检索仍强制 `need.biz_line ∪ public`；禁止静默跨库。
3. **LibraryItem 仍是文档主实体**：chunks 从属条目，不另建文档真相源。
4. **可降级**：embed/rerank 失败时 retrieve 降级关键词；索引失败可 `reindex`。
5. **CI 可测**：`PM_AI_GATEWAY_MODE=stub` 下确定性向量与 stub rerank，无外网依赖。

---

## 2. 与愿景文档的映射

| `knowledge-database.md` | 本项目落地 |
|-------------------------|------------|
| Ingestion & Connectors | 沿用上传/手建；真 Connector 非本轮 |
| Parsing & Chunking | `library_chunks` + 标题树切块流水线 |
| Hybrid Retrieval & Vector | pgvector + 关键词 + RRF + Adapter.rerank |
| Asset Management & Governance | 沿用 stale / citations / L1–L3；本轮加 `index_status` |
| AI Augmentation & Consumption | 本轮：库页 hybrid 搜索；Agent RAG 后续 |

| 愿景表 | 本项目表 |
|--------|----------|
| `kb_documents` | `library_items`（+ 索引状态字段） |
| `kb_chunks` | `library_chunks` |

---

## 3. 数据模型

### 3.1 `library_items` 增量

```text
index_status: pending | indexing | ready | failed   # 默认 pending；无正文可 ready+0 chunks
index_error:  string?
indexed_at:   timestamptz?
```

### 3.2 `library_chunks`（新表）

```text
LibraryChunk
  id: UUID PK
  library_item_id: UUID FK → library_items ON DELETE CASCADE
  chunk_index: int
  content: text
  token_estimate: int
  metadata: jsonb          # { heading_path: string[], breadcrumbs?: string }
  embedding: vector(D)     # D = PM_AI_EMBED_DIM，默认 1024
  created_at / updated_at
  UNIQUE (library_item_id, chunk_index)
```

- 扩展：`CREATE EXTENSION IF NOT EXISTS vector`
- 索引：余弦距离（HNSW 优先；若环境限制则 ivfflat）
- 鉴权过滤：chunk JOIN item，复用现有 corpus 谓词（`biz_line_id` / `scope=public`）

### 3.3 配置

```text
PM_AI_EMBED_DIM=1024
PM_AI_EMBED_MODEL=          # 空则回退 PM_AI_GATEWAY_MODEL 或 stub-embed
PM_AI_EMBED_PATH=/v1/embeddings   # POST {embed_base}{path}
PM_AI_RERANK_PATH=/v1/rerank      # POST {rerank_base}{path}
# 可选覆盖（与 chat 端点不同供应商时）：
PM_AI_EMBED_BASE_URL=
PM_AI_EMBED_API_KEY=
PM_AI_RERANK_BASE_URL=
PM_AI_RERANK_API_KEY=
```

`mode=stub` 时忽略外网，使用确定性伪向量与重叠分 rerank。

---

## 4. 切块与索引流水线

### 4.1 输入

- 优先 `LibraryItem.body_text`
- 为空则退回 `snippet`
- 二者皆空：`index_status=ready`，0 chunks

### 4.2 策略（标题树 + 块级）

1. 按 Markdown AT1–H3 / 空行块切分为语义块，维护 `heading_path`
2. 单块超过约 800 tokens：在段落边界再切，overlap 约 80 tokens
3. **禁止**固定字数腰斩句子（测试需覆盖）

### 4.3 触发

| 事件 | 行为 |
|------|------|
| POST create / upload | 切块 + embed |
| PATCH `body_text` / `snippet` / `status→published` | 删除旧 chunks 后重索引 |
| `POST .../reindex` | 强制重索引 |
| 归档 Need 投影 | **不**切块、不进 vector 语料（list 投影逻辑不变） |

流程：`index_status=indexing` → 写 chunks → embed 批量写入 → `ready`；异常 → `failed` + `index_error`。

同步执行可接受（P0 体量）；若单次超时，仍保持同步 API + failed 可重试，不引入任务队列（本轮）。

---

## 5. 检索架构

### 5.1 流

```text
[query + need_id|biz_line_id]
        │
        ├─ resolve effective corpus (biz ∪ public)     # 既有 §4.1
        │
        ├── keyword Top N (chunk.content) ──┐
        │                                   ├── RRF 合并去重(chunk_id)
        └── vector Top N (embed⊕pgvector) ──┘
                        │
                        ▼
              Adapter.rerank → Top K
                        │
                        ▼
         聚合 LibraryItem + best_chunk 摘要
                        │
                        ▼
         assert 无跨库；写 RetrievalLog
```

### 5.2 modes

| mode | 行为 |
|------|------|
| `hybrid`（**默认**） | 上图完整路径 |
| `keyword` | 仅关键词（兼容旧行为，粒度为 chunk 再聚合到 item） |
| `vector` | 仅向量 + rerank |
| `paste` | 与 keyword 相同入口（长文本粘贴找出处） |

### 5.3 RRF

标准 Reciprocal Rank Fusion；`k` 常数可配置（默认 60）。合并键为 `chunk_id`。

### 5.4 AiGatewayAdapter 扩展

```text
embed(texts: list[str]) -> list[list[float]]   # 维数 = PM_AI_EMBED_DIM
rerank(query: str, documents: list[str]) -> list[{ index, score }]
```

- **stub embed**：由文本 hash 生成稳定伪向量并 L2 归一化  
- **stub rerank**：按 query token 与 document 重叠比例排序  
- **live**：`POST {embed_base}{PM_AI_EMBED_PATH}`（默认 `/v1/embeddings`）；rerank 为 `{rerank_base}{PM_AI_RERANK_PATH}`；失败抛 `AiGatewayError`，由 retrieve 捕获并降级

### 5.5 降级

1. embed 失败 → 本请求改 keyword-only，log 记 `degraded=embed`  
2. rerank 失败 → 使用 RRF 序，log 记 `degraded=rerank`  
3. 条目 `index_status!=ready` → 不参与 vector 支路；仍可 keyword 命中 snippet/title（item 级回退）

---

## 6. API 契约

前缀 `/api/v1`。

### 6.1 `POST /library/retrieve`（升级）

**请求**（字段兼容旧客户端）：

```json
{
  "query": "验证码频控",
  "need_id": "d1",
  "biz_line_id": null,
  "top_k": 8,
  "modes": ["hybrid"]
}
```

**响应 hit 扩展**：

```json
{
  "hits": [
    {
      "id": "…",
      "title": "…",
      "snippet": "条目级摘要",
      "level": "L2",
      "biz_line_id": "…",
      "scope": "biz",
      "type": "clause",
      "chunk_id": "…",
      "chunk_content": "命中切片原文（截断）",
      "heading_path": ["支付", "退款"],
      "score": 0.87
    }
  ],
  "biz_line_id": "…",
  "mode": "hybrid",
  "degraded": null
}
```

错误码保持：`NO_BIZ_LINE`、`CROSS_KB_DENIED`、`INVALID_MODE`。

### 6.2 `POST /library/items/{id}/reindex`

- 200：返回 `{ id, index_status, chunk_count }`  
- 404：`ITEM_NOT_FOUND`

### 6.3 列表 / 详情

`LibraryItemOut` 增加可选 `index_status`、`indexed_at`（库页可不展示，设置/排障可用）。

### 6.4 库页搜索与 `kb` 映射

| UI `kb` | retrieve 行为 |
|---------|----------------|
| 业务线 code | `biz_line_id` = 该线 |
| `all` | 开发态：对授权业务线各取 Top，合并截断至 `top_k`（实现可并行或串行） |
| `design` | 不走 retrieve；仍展示设计系统面板 |
| `need` | 不走 vector；继续归档投影 list + 本地/API 关键词过滤 |

类型 chip / 无 hybrid 时的浏览列表：仍用现有 `GET /library/items`。

---

## 7. 前端（库页）

1. **显式搜索提交**（回车或「搜索」按钮）→ `POST /library/retrieve`（hybrid）；输入过程不请求。库页默认 `include_public=false`（业务线内检索）；Agent 仍默认 `biz∪public`。详见 [`2026-11-12-kr6-backfill-search-submit-design.md`](./2026-11-12-kr6-backfill-search-submit-design.md)。  
2. 结果渲染：现有 DocCard / NeedCard 结构；DocCard 下增加「命中：{chunk 摘要}」，并对查询词做正向最大匹配高亮  
3. `index_status=indexing|failed`：toast 提示；可选降级 `GET /items?q=`  
4. 不新增富文本编辑器；上传/手建流程不变，成功后依赖后端自动索引；种子条目由 lifespan `backfill_library_index` 补齐  

---

## 8. 测试要点

1. 切块：含多级标题的 Markdown 不断句腰斩；空 body 用 snippet  
2. `retrieve(need_A)` 不含业务线 B 的非 public 条目（既有红线保留）  
3. stub hybrid：固定语料 + 固定 query → 命中预期 `chunk_id`；rerank 可改变顺序  
4. reindex：旧 chunk 删除、新 chunk 替换、`index_status=ready`  
5. embed 失败降级：仍返回 keyword hits，`degraded=embed`  
6. 库页契约（单测或组件测）：hit 含 `chunk_content` 时展示命中行  

---

## 9. 实现波次建议（供 writing-plans）

| 微任务 | 内容 |
|--------|------|
| K.R.1 | pgvector 扩展 + `library_chunks` 迁移 + item 索引字段 |
| K.R.2 | 切块服务 + 索引触发（create/upload/patch/reindex） |
| K.R.3 | Adapter `embed`/`rerank` + stub/live |
| K.R.4 | hybrid retrieve（RRF + rerank）+ RetrievalLog + 单测 |
| K.R.5 | 库页搜索接线 + 命中切片 UI |
| K.R.6 | 种子回填索引 + 验收清单；停 · 人审 |

每任务仍遵守人工 Pass / 提交门禁。

---

## 10. 开放决策（已拍板）

| 项 | 决定 |
|----|------|
| 范围 | 检索升级（切片+向量+混合+真 Rerank） |
| Embedding | `AiGatewayAdapter.embed` |
| 切块 | 标题树 + Markdown 块级 |
| 融合 | 关键词 ∪ 向量 → RRF → Adapter.rerank |
| 交付面 | 后端 + 库页 hybrid（条目+切片摘要） |
| 文档模型 | 扩展 LibraryItem，不新建 kb_documents |
| Need 投影 | 本轮不向量化 |
