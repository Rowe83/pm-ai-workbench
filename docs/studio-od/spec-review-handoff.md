# A07/A08 交接

SpecificationService(gateway).draft(SpecRequest) 实现统一 SpecPort。提示词在 services/ai_engine/prompts/studio_spec/system.md。会调用项目 AiGatewayAdapter.chat，正文通过 doc_structure 五章校验，缺章列为 blocking gap；输入待确认逐项保留，人工段落若被模型遗漏则补回，版本依据由服务端附加。没有原型仍可生成，空响应不编造文档。

ReviewService(session) 的 state/propose/confirm/withdraw/save_document 全部仅 flush。HTTP studio_review.router 暴露 E14/E15，采用 studio_jobs.get_principal，装配者需统一覆盖可信身份。公共路由注册由 A14 完成。

propose(need_id,thread_id,actor_id,expected_revision,proto_id=None,doc_id=None) 在任务内持久化30分钟提议；不修改 stage 或 revision。confirm(need_id,proposal_id,actor_id,expected_revision) 固定版本、核对归属、时效、引用和 active_job_id，再递增 revision、写 Review 和 History。HTTP层另校验请求 thread 和作品版本，同事务保存幂等回执并commit。withdraw使提议失效。save_document保留父引用和sourceProtoId，另存新版本并检查基准，调用者明确fork才可基于历史保存。

尚未支持的边缘行为：visualEquivalenceReason 自动放宽不同快照的视觉评审（当前保守阻断）；人工保存历史文档与最新业务快照差异的精细staleReasons；外发和完整确认消息由任务集成者统一追加。不得把这些未联调行为写成通过。

测试命令 api/.venv/bin/python -m pytest api/tests/studio/specification api/tests/studio/review -q，共8项通过。覆盖无原型、空响应、人工条款、版本来源、评审固定与重复、提议过期/撤销、旧revision、手工另存与HTTP匿名拒绝。首次执行分别因缺实现失败，再逐项通过。
