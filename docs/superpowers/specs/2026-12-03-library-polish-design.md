# Batch 1：知识库打磨（解析 · 摘要关键词 · 检索质量 · 降级标记）

- **状态**：Accepted（2026-12-03）
- **日期**：2026-12-03
- **父计划**：可用性打磨总览（Usability Polish Master）
- **实现计划**：[`../plans/2026-12-03-library-polish.md`](../plans/2026-12-03-library-polish.md)
- **前置**：知识库检索升级（2026-11-11）已完成；`embed` / `rerank` 已启用

---

## 0. 已拍板决策

| 议题 | 决定 |
|------|------|
| 上传格式 | PDF（文本型，无 OCR）/ TXT / Word(docx) / Markdown |
| 扫描 PDF | 明确 4xx，不阻断其他格式 |
| 摘要关键词 | 上传后经 `AiGatewayAdapter.chat` 生成；失败 → 正文截断摘要 + 空关键词，不阻断上传 |
| 展示 | 列表卡 + 条目详情均展示摘要与关键词标签 |
| 检索改进 | 排序、切片粒度、同义词/口语召回（静态小词典扩展查询） |
| 命中来源标签 | 本轮不做 |
| 降级 UI | 侧栏与库页检索显示「当前为关键词检索（语义检索未启用）」 |

---

## 1. 目标与非目标

### 1.1 目标

1. 四种格式上传得到可读 `body_text` 并进入索引。
2. 条目具备 `snippet`（摘要）与 `keywords`（字符串数组）。
3. 切片长度更均衡；命中摘要可读（含 heading 上下文）。
4. 同义词查询（如「短信码」→「验证码」）可召回相关条目；排序更偏相关。
5. `degraded` 为 `embed` / `rerank` 时前端可见降级标记。

### 1.2 非目标

- OCR、飞书同步、混合检索架构重写、命中通道可解释标签。

---

## 2. 设计

### 2.1 上传解析

新增 `api/app/knowledge/parsers.py`：

| 扩展名 / MIME | 行为 |
|---------------|------|
| `.txt` / `.md` / `.markdown` | UTF-8（含 BOM）解码；非法编码 → 400 |
| `.pdf` | `pypdf` 抽文本；空白/过短 → 400 `PDF_NO_TEXT` |
| `.docx` | `python-docx` 段落拼接；失败 → 400 |
| 其他 | 400 `UNSUPPORTED_FILE_TYPE` |

`POST /items/upload` 调用解析器，再用摘要服务填充 `snippet`/`keywords`，再 `_create_item` + reindex。

### 2.2 摘要与关键词

- Schema：`library_items.keywords` → `JSONB` 默认 `[]`（Alembic 迁移）。
- Prompt：`services/ai_engine/prompts/library_summarize.yaml`，要求 JSON：`{"summary":"...","keywords":["..."]}`（summary ≤180 字，keywords ≤8）。
- 服务：`api/app/services/library_summarize.py`；stub/失败降级：`body_text[:180]` + `[]`。
- 序列化：`LibraryItemOut.keywords: list[str]`。

### 2.3 切片

- 默认 `max_tokens=640`、`overlap_tokens=96`；过短块（&lt;40 tokens）与同 heading 邻块合并（若合并后 ≤max）。
- 索引写入时 chunk `content` 前缀可选 `「/」.join(heading_path)` 一行，便于摘要可读与检索。

### 2.4 检索：同义词 + 排序

- `api/app/knowledge/synonyms.py`：静态词典（含 短信码↔验证码 等 PM 常用对）；`expand_query(q) -> str` 把命中同义词并入查询串。
- hybrid / keyword 路径在召回前对 query 做 expand；`has_lexical_overlap` 对**扩展后**的 query 判定。
- RRF 后：若 rerank 可用优先；词汇重叠命中提升但仍保留纯语义高分候选（不整表硬滤为空），仅当最终无 hit 时回退 keyword。

### 2.5 降级标记

- API 已有 `RetrieveResponse.degraded`。
- Think 侧栏与库页检索区：`degraded in {embed, rerank}` 时展示小标记文案：「当前为关键词检索（语义检索未启用）」。

### 2.6 前端

- `upload-sheet`：`accept=".pdf,.txt,.md,.markdown,.docx"`；错误 toast 展示后端 detail。
- 列表 `DocCard` / 详情：摘要（snippet）+ keywords chips。
- `useAsideRetrieve` / `library-view` 透传并展示 `degraded`。

---

## 3. 验收

1. 上传 md/txt/docx/文本 PDF → 有 body、snippet、可索引。
2. 扫描 PDF → 4xx 明确错误。
3. stub 下摘要降级不阻断；live 下通常有 keywords。
4. 「短信码」可命中含「验证码」的 fixture。
5. 人为关掉 embed 时侧栏出现降级标记。
