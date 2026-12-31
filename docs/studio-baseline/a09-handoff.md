# A09 需求与成果读服务 · 交接记录

执行者：A09 开发智能体（Claude Code / glm-5.3）。分支 20261230_feature_知行统一创作共享工作树，未提交、未推送。范围依据任务卡 A09 与 01 契约，接口 E02 E07 E08 E09 E10 E11 E12 E13 E16 全部实现。

## 一、实际文件清单

全部为新增文件，未修改任何已存在文件（含 router.py、config.py、models/__init__.py）。

| 文件 | 内容 |
|---|---|
| api/app/studio/queries/__init__.py | 读服务：授权、游标、投影、E02/E07–E13/E16/E10 全部逻辑 |
| api/app/api/v1/studio_queries.py | 路由：prefix=/studio，9 个端点，事务边界在路由层 |
| api/tests/studio/queries/conftest.py | 双业务线授权矩阵种子（alice/carol 同线、bob 异线；评审后新稿、纯草稿、归档、旧数据无 state 等场景） |
| api/tests/studio/queries/test_thread_view.py | E02 消息翻页/锚点/授权/游标绑定、E16 列表与活跃度排序 |
| api/tests/studio/queries/test_needs_reads.py | E07 范围与筛选、E08 详情、E09 历史 |
| api/tests/studio/queries/test_artifacts_reads.py | E11 版本列表、E12 元数据、E13 预览协议 |
| api/tests/studio/queries/test_resume.py | E10 复用/新建/幂等/拒绝 |
| api/tests/studio/queries/test_contract_shape.py | 各响应回验 A01 冻结契约模型 |

## 二、测试证据

开发顺序为先写失败用例再实现。红灯阶段 35 项全部因 `ModuleNotFoundError: No module named 'app.api.v1.studio_queries'` 失败，与"接口不存在"的缺失行为一致；随后实现至全绿。

| 命令（项目根 pm-ai-workbench） | 结果 |
|---|---|
| cd api && uv run --extra dev pytest tests/studio -q | 73 passed, 1 warning in 1.02s（开工基线 36 项 + 本任务新增 37 项） |
| cd api && uv run --extra dev pytest tests -q | 319 passed, 1 warning in 4.51s（全量无失败） |

警告为既有 StarletteDeprecationWarning（httpx），与本任务无关。全量通过含此前 3 项 proto_edit 存量失败，系并行智能体的修复，非本任务改动。开工时 tests/studio 实测基线为 36 项通过（进度文档早期记录过 54 项口径，与本卡开工时点实测不符，以实测为准）。

运行时依赖核查：queries 服务模块不 import 任何 app.api/app.main；路由模块仅从 studio_jobs 引用 get_principal（与 A08 studio_review 相同模式）；无任何文件引用 studio_queries（router.py 未装配，装配属 A14）。当前测试直接 include 本 router 验证。

## 三、接口语义决定（请 A10/A11/A12/A13/A14 核对）

1. 游标：base64url(JSON {f:筛选绑定, k:[排序键,id]})，不透明可升级。f 与请求筛选不符一律 400 INVALID_CURSOR。所有列表按双键倒序 keyset（无漏重），limit 默认 20、1–100 之外 422 INVALID_INPUT。
2. E02：无参取最新一页（升序返回），nextCursor 指向本页最旧消息，before 翻更早；messageId=定位锚，返回"以该消息结尾"的窗口（含该消息），供历史跳转使用。activeJobs 只含本人非终态作业；proposal 只含本人未消费未过期提议。无 scope 行的旧线程按其绑定需求的读权限只读放行。
3. E07：tracked 排除草稿与归档；drafts 仅本人；stage 仅五值（draft 会 422）；q 匹配需求名或业务线名；未授权 bizCode 筛选返回空页不报错（防探测）。updatedAt 取 coalesce(state.last_activity_at, need.updated_at)，旧需求在首次产生 studio 状态后排序来源切换。
4. E08：displayRefs 严格取评审版本（无评审才取 head），不泄露更新草稿；hasNewDraft=heads 与评审引用不一致；overview/rules/pending 取当前快照（rules 仅 confirmed facts）；blockers 取当前 head 的阻断缺口消息；history 内嵌首页 10 条；links 目前仅旧 ui_link（type=prototype，source=legacy）；resumeAllowed=本人可写且未归档。nextAction 文案：draft「完善草稿后发起评审」、review 有新稿「草稿已有更新，确认后发起新评审」否则「跟进研发处理」、developing「跟进测试进展」、testing「跟进上线发布」、released「需求已上线，可跟进效果」、unknown「继续讨论以同步最新进度」。
5. 旧数据投影：无 state 行的需求 stage=unknown、stageSource=""（前端 tracking-logic.ts 空值渲染"未同步"，已核对）；revision=0。
6. E09：recordedAt、id 倒序；引用他人 scope 会话的条目 threadId/messageId 置空（隐藏来源标识），本人会话保留定位。
7. E10：先查幂等回执；无会话时锁 need 行后复查再创建（Title=需求名，直接绑定 need_id，scope owner=本人），并惰性建 state（stage=unknown，不当草稿吞旧记录）；已有会话返回最近活跃者（活跃度=max(线程行更新时间, 最新消息时间)，因 A05 追加消息不刷新 threads.updated_at）；回执内存 {'created','body'} 包装以在重放时还原 200/201。归档 403 ACTION_DENIED；无权一律 404。
8. E11：kind 给定时按版本倒序；跨 kind 按创建时间倒序。
9. E12：原型只回 {entry,byteLength,previewAvailable}，绝不在 JSON 中内联 HTML；文档回 {markdown,gaps}；staleReasons 含 SNAPSHOT_BEHIND（快照已更新）/SOURCE_PROTO_BEHIND（文档引用的原型已被替代）。html_bytes 为延迟列，列表与详情不加载字节，previewAvailable 用存在性子查询判定。
10. E13：命中返回不可变字节，Content-Type text/html、Cache-Control no-store、X-Content-Type-Options nosniff；文档或无字节 404。隔离执行（sandbox、无外联）由 A12 客户端完成并联测。
11. E16：仅本人 scope 会话，按活跃度倒序，q 匹配标题；绑定需求失权（业务线收回、他人草稿）的会话从列表隐藏。
12. 错误体统一 {detail:{code,message,retryable,traceId,currentRevision?}}，状态码 400/401/403/404/409/422；message 暂以 code 充当（与 A05/A08 现状一致），文案可后续统一。

## 四、替身与真实验证的区别

- 数据库为内存 SQLite，非 PostgreSQL 16：keyset 的 OR 展开、coalesce/case、ilike 在两侧等价，但 resume 的 with_for_update 在 SQLite 为空操作，行锁串行化未在 PG 实测；timestamptz 往返以 utc() 归一模拟。
- 身份为依赖注入 Principal 覆盖；get_principal 仍是 A02 的 401 占位桩，真实身份接线后需回归。
- E10「并发不重复」证明的是锁后复查逻辑（第二次调用复用同一线程、scope 主键兜底）；真实双连接并发依赖 PG 行锁，未做。
- E13 验证到协议层（字节逐一致、三个响应头）；iframe 沙箱内的实际隔离与无外联属 A12/A15 浏览器验收。
- 旧数据（origin='legacy'、legacy_key）由测试夹具直插，A03 的真实导入链路未跑。

## 五、未决风险

1. A14 需在 app/api/v1/router.py 挂载 studio_queries.router（本任务唯一装配动作）。
2. E07 q 与授权均按需求主业务线（冻结的 access 策略口径）；need_biz_lines 次线未参与，若产品要求次线可见需向 A01 提升版。
3. 旧线程无 scope 行时按绑定需求的读权限放行（同线读者可见旧会话），沿用"旧接口同一授权策略"，T12 验收时请专门确认此口径。
4. E10 回执内格式 {'created','body'} 为内部包装，若 A05 回执消费方有统一约定请知会。
5. E02 消息 hydration 为按页批量查询（IN），limit 100 上限内可接受；万级消息线程未压测。
6. 归档需求详情仍可读（列表排除、resume 拒绝），如需详情也 404 请在验收时提出。

## 六、回退动作

本任务纯增量、零共享文件改动。回退即删除三个路径：api/app/studio/queries/、api/app/api/v1/studio_queries.py、api/tests/studio/queries/，并删除本文件。无迁移、无配置、无依赖变更需要撤销。
