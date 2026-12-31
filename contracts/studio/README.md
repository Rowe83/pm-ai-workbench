# Studio v1 冻结契约

版本 1.0.0。接口依据 doc/20261230_知行统一创作与需求追踪/01_契约与数据.md。

- Python 导出位于 app.schemas.studio，内部端口位于 app.schemas.studio.ports。
- TypeScript 导出位于 web/src/lib/studio/generated/index.ts。
- fixtures.json 提供同一命令、回执、事件、两授权主体及非法命令，消费者必须使用固定 ID。
- openapi.json 覆盖 E01–E17。schemas.json 覆盖传输模型与 StudioEvent 验证。事件帧的 event 对应 StudioEvent.type，data 序列化时不需要重复 type 时消费者应补回。
- nullable 可选字段以 null 表示。Pydantic 可接受 snake_case 内部名，HTTP 使用 by_alias=True。
- 传输写入模型拒绝额外字段。事件对新增字段容忍，同时校验事件类型与必需 payload。

从项目根目录执行：

```sh
uv run --project api --extra dev python contracts/studio/generate.py
uv run --project api --extra dev python contracts/studio/test_contract.py
```

生成不依赖数据库，不读取密钥。生成的文档只声明接口，实际业务路由需由各模块实现。schema 变更须重新生成并通知消费者。
