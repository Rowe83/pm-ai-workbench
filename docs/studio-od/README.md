# A06 Open Design 适配交接

已实现服务器端传输 OpenDesignRunAdapter 与统一 DesignPort 实现 DesignService。适配器不提交业务事务，不自动重发未知上游请求。复用现有项目绑定时由调用方提供授权后的 Binding，创建项目使用已有 app.design.open_design_adapter.OpenDesignAdapter。

调用使用统一 app.schemas.studio.ports.DesignRequest / DesignOutput / RunObserver。DesignService(adapter, agent, model, provider=None, verified_base_artifact_id=None) 接收服务端配置。baseArtifactId 非空时，必须提供由工作进程核对绑定内容后获得的 verified_base_artifact_id。历史导入未通过真实测试前不得以当前绑定冒充历史分支。

适配器提供 start/status/cancel/events/export，稳定 clientRequestId 交由上层持久化。events 输出原始上游事件仅供工作进程映射，不可直接交给浏览器。当前 DesignService 使用实际状态轮询，刷新不会触发重新生成。取消请求发送后抛出 CANCELED，上层仍需查询上游终态后释放绑定写锁。超时抛出 UPSTREAM_UNKNOWN，不能重发任务。

导出要求 succeeded、deliverableValid=true、deliverableEntryFile 与 complete manifest 一致，并检查单文件 HTML、大小和外部依赖声明。HTML 静态资源检查不能代替浏览器运行隔离，所有脚本必须在 A12/A14 实现的无权限预览环境执行。抽取的可见文字与控件不包含脚本文本，业务规则和交互状态仍需要单独核验，不假称自动验证通过。

本机真实探测在 probe-result.json。只读查询确认 0.27.3；opencode/codex 不可用，claude 可用。已获父任务授权，使用 claude/sonnet 创建独立合成项目，没有读取密钥或更改用户模型配置。probe.py 可从仓库根显式运行，每次新建合成项目；禁止作为自动单测执行。开发进度看结果文件，真实结果须与替身测试区分。

验证命令为 api/.venv/bin/python -m pytest api/tests/studio/design -q，首次 6 项因缺实现失败，补实现后持续扩展至 12 项通过。覆盖请求稳定标识、scope、当前轮产物校验、动态入口、SSE恢复、丢回执、取消、外部依赖和历史基准保护。依赖中的 pytest_asyncio 和 starlette 存在既有弃用警告。

## 本轮真实探测终态

使用项目 53dfdd0f-166c-471a-abb0-6fc2b749dee1、会话 91898ee4-d73b-4443-a57f-2d073b69e1ed，代理 claude，模型 sonnet。首稿 run 4c366082-d9a4-426a-9f8d-8e8909155d1b succeeded，186.6 秒，member.html 有效。首次续改 bdd90f09-908f-435e-9407-7e5449ef73d9 succeeded，60.3 秒。再次续改 11fb5063-b757-462f-9802-2c6733a9d6c4 在84.4秒后 failed，RATE_LIMITED，deliverableValid=false。

因此无界面首稿、同会话修改、真实终态及产物入口字段已经验证。完整三轮成功链路未通过，当前不得发布为已全部验收。未自动重试未再次计费提交。失败后未将上一次文件冒充本轮成果；当前工作区需对账后再续写。历史分支、独立导出快照和浏览器交互仍需整体联调验证。
