一个真正达到“企业级生产可用”**、且能与你当前的 **AI 产品经理（PM）工作台** 深度融合的知识库（Knowledge Base），绝不仅仅是一个简单的“文件夹 + 文件列表”。它需要兼顾**“数据输入、智能处理、精准检索、安全权限、资产复用”的全生命周期。

以下为您详细拆解一个完整知识库的核心功能模块及架构设计方案：

---

### 一、 知识库核心功能全景图

一个完整的知识库系统通常包含以下 **5 大核心功能模块**：

1. **多源异构数据接入层 (Ingestion & Connectors)**：解决“数据怎么进来”的问题。
2. **智能解析与切片引擎 (Parsing & Chunking Pipeline)**：解决“数据怎么被理解”的问题。
3. **混合检索与向量化服务 (Hybrid Retrieval & Vector Engine)**：解决“数据怎么被精准找出来”的问题。
4. **知识资产管理与权限体系 (Asset Management & Governance)**：解决“谁能看、谁能改、怎么沉淀”的问题。
5. **AI 增强与消费终端 (AI Augmentation & Consumption)**：解决“知识怎么服务于 Agent 和业务”的问题。

---

### 二、 各模块详细设计方案

#### 1. 多源异构数据接入层 (Ingestion Module)

企业内部的知识往往散落各处，知识库必须支持多渠道的自动或手动同步。

* **核心功能**：
* **文件直传**：支持 Markdown、PDF、Word (.docx)、Excel、TXT、富文本等常见格式。
* **外部平台同步 (Connectors)**：支持飞书云文档（Feishu Docs）、Confluence、Notion、Jira 评论与归档、GitHub Wiki 的定时拉取或 Webhook 实时同步。


* **数据库设计 (`knowledge_sources`)**：
* `source_id` (UUID)
* `source_type` (Enum: `file`, `feishu`, `confluence`, `manual`)
* `source_url_or_path` (存储路径或外部链接)
* `sync_status` (Enum: `pending`, `syncing`, `success`, `failed`)
* `updated_at` (最后同步时间)



#### 2. 智能解析与分块引擎 (Parsing & Chunking Pipeline)

大模型无法直接吞下一整本百页的 PRD 或规范手册，必须进行结构化切片。

* **核心处理流程**：
1. **结构化提取**：使用 `pdfjs-dist` 或 Python 的 `unstructured` 库解析文件，提取出标题 (`H1/H2/H3`)、段落、表格。
2. **智能语义切片 (Semantic Chunking)**：
* **拒绝盲目按固定字数切断**（容易把一句话切两半）。
* 采用“标题树 + Markdown 块级切分”策略，确保每一个 Chunk 包含完整的语义上下文（例如：一个完整的用例、一条合规红线）。


3. **自动化标签与摘要生成**：调用轻量级模型为每个 Chunk 自动打上标签（如：#安全规范 #支付链路 #前端组件）。


* **数据库设计 (`knowledge_chunks`)**：
* `chunk_id` (UUID)
* `document_id` (关联的外键)
* `content` (文本切片内容，大小约 500-1000 tokens)
* `chunk_index` (在文档中的顺序)
* `metadata` (JSON 格式：包含标题路径、面包屑导航、标签)
* `embedding` (向量字段，基于 PostgreSQL 的 `pgvector` 插件，维度如 `1536` 或 `1024`)



#### 3. 混合检索与向量化服务 (Hybrid Retrieval Engine)

单一的向量检索（Vector Search）在面对产品专有名词（如内部系统代号、特定组件名）时容易失准，必须采用**混合检索（Hybrid Search）**。

* **核心检索策略**：
* **向量检索 (Semantic Search)**：基于 `pgvector` 的 Cosine Similarity 或 L2 距离，理解语义相似性。
* **全文关键词检索 (Keyword Search / BM25)**：基于 PostgreSQL 的 `tsvector`（中文分词插件），精准匹配专有名词、错误码、ID。
* **Rerank 重排 (交叉编码器)**：使用 `BGE-Reranker` 或 Cohere Rerank 对初筛出的前 20 个结果进行深度交叉评分，取 Top 5 精准送给 AI Agent。


* **检索流程设计**：
```
[用户提问 / Agent 请求] 
       │
       ├──> 向量检索 (Top N) ──┐
       │                       ├──> [合并去重] ──> [Rerank 重排] ──> [Top K 精准上下文]
       └──> 关键词检索 (Top N) ──┘

```



#### 4. 知识资产管理与治理体系 (Governance & Lifecycle)

知识库如果不加治理，很快就会变成“赛博垃圾场”。

* **核心功能**：
* **版本控制与 Diff**：当一份产品规范或合规文档被修改时，系统自动生成历史版本，支持类似 Git 的 Diff 对比（谁在什么时间改了哪条规则）。
* **失效与过期机制**：对于半年没有被引用、且关联的业务模块已经下线的 PRD，系统自动打上“疑似过期 (Stale)”标签，提醒 PM 归档或更新。
* **细粒度权限控制 (RBAC)**：区分“公开查阅”、“部门私有”、“核心机密（如财务与核心架构）”。



#### 5. AI 增强与消费终端 (AI Augmentation & Consumption)

知识库不仅是给人看的，更是为你的六大 Agent（洞察、评估、PRD 生成、合规预检）提供“长短期记忆”的弹药库。

* **核心消费场景**：
* **RAG 增强生成**：当 PRD 生成 Agent 启动时，自动检索历史同类功能的 PRD 片段，确保新写的需求符合团队既定规范。
* **合规预检比对**：合规预检 Agent 将生成的草案与知识库中的“红线合规条目”进行余弦距离比对，自动抓取违规项。
* **知识库问答 (Chat with KB)**：允许产品经理在侧边栏直接向知识库提问（例如：“*我们上个月关于退款流程是怎么定义的？*”），并精准给出原文溯源链接。



---

### 三、 数据库 ER 核心表结构设计 (PostgreSQL)

为了让你在项目中直接落地，以下是知识库核心表结构的简化 SQL 伪代码：

```sql
-- 1. 文档主表 (存储原始文档元数据)
CREATE TABLE kb_documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title VARCHAR(255) NOT NULL,
    source_type VARCHAR(50) NOT NULL, -- file, feishu, confluence
    content_markdown TEXT,            -- 原始完整 Markdown
    created_by VARCHAR(100),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 2. 切片与向量表 (存储切片及 pgvector 向量)
-- 需要先安装扩展: CREATE EXTENSION vector;
CREATE TABLE kb_chunks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    document_id UUID REFERENCES kb_documents(id) ON DELETE CASCADE,
    chunk_index INT NOT NULL,
    content TEXT NOT NULL,            -- 切片文本
    tokens_count INT,
    metadata JSONB,                   -- 存储标题层级、面包屑等
    embedding vector(1536)            -- 对应模型的向量维度
);

-- 创建向量索引以加速检索
CREATE INDEX kb_chunks_embedding_idx ON kb_chunks 
USING ivfflat (embedding vector_cosine_ops) WITH (lists = 100);

```

### 💡 落地建议

在你的 AI PM 工作台中，**千万不要去重造“知识库前端编辑器”的轮子**。前端直接复用你项目中已有的 Tiptap 富文本编辑器或 Markdown 预览组件，而后端则依托 **PostgreSQL + pgvector** 搭建轻量级 RAG 检索服务，即可用最低的成本实现一个极具竞争力的企业级垂直知识库。