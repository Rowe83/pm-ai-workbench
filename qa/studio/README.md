# A15 本地浏览器验收

在 pm-ai-workbench 的当前集成工作树运行。需要 Node.js、Chromium、安装了本项目依赖的 API Python 环境，以及已安装依赖的 web 目录。默认使用 `api/.venv/bin/python`，可用 `A15_PYTHON` 指定解释器的绝对路径。

```sh
cd qa/studio
npm ci
npx playwright install chromium
npm run test:fixture
npm run test:mock
```

| 命令 | 行为 |
|---|---|
| `npm run test:mock` | 依次运行 1440×900、1280×800、390×844，每档新建临时库和浏览器上下文。使用页面正常入口、真实 API/SSE、独立 worker 和 HTTP 替身上游。 |
| `A15_WIDTH=390 npm run test:mock` | 单独复跑窄屏；也可指定 1440 或 1280。 |
| `npm run test:api` | 单独核对 API、真实 worker、上游协议、P4/D2 与重复确认幂等。 |
| `npm run test:legacy` | 关闭 Studio 开关，检查能力、旧需求 API 和旧页面回退。 |
| `npm run test:live` | 对已获准的全新本地合成实例跑浏览器流程。需设置 `A15_LIVE_SYNTHETIC=1`，并显式提供 `A15_API`、`A15_WEB` 两个 127.0.0.1 HTTP 源。可用 `A15_BIZ_LABEL` 指定授权业务线名称。 |

mock、api 和 legacy 在回环启动服务。API 与 worker 共享本轮独立 SQLite，建表使用产品 API 所注册的 ORM 元数据，唯一预置业务数据是 A15 合成会员业务线。启动器禁读仓库 dotenv，并从干净环境启动 API、worker 和临时 Web 副本。测试结束清理临时库及启动的进程。浏览器限制请求至本轮配置的 Web 和 API 源；OpenAI 兼容端点及 Open Design 均由本轮 HTTP 替身处理。

live 需预先启动真实本地实例和 worker，授权业务线并准备合成业务规则。每次运行会写入合成需求，复跑用新库。live 检查浏览器链路和版本关联，具体试算模拟标签由 mock 单独检查。live 保留 Playwright JSON 摘要，关闭录像、截图和 trace。

## 取证

默认目录为 `docs/studio-acceptance/evidence/<UTC 时间>/<宽度>/`，可用 `A15_EVIDENCE` 指定输出根目录。包含 Playwright JSON、阶段截图、失败截图与 trace、API/Web/worker 日志、SQLite 对象和事件元数据，以及替身的操作序列。数据为合成员工、业务线、对话、版本和 UUID。SQLite 取证只读，不输出对话正文、凭证或 HTML 内容。

```sh
npx playwright show-trace '<某次失败的 trace.zip>'
```

## 故障注入

| 注入 | 执行方式 | 核验 |
|---|---|---|
| 本轮 OD 产物无效 | `A15_FAULT=invalid-design npm run test:api` | 首稿作业失败，返回 NO_DELIVERABLE，无原型 head。 |
| P4 后规格首次返回 503 | `A15_FAULT=spec-503 npm run test:api` | P4 保留，D1 继续指向 P3；仅重试规格后得到 D2，评审固定 P4/D2。 |
| 浏览器断流、SSE 乱序、租约抢占、跨用户、历史迁移、预览恶意内容、真实上游不可用 | 按 doc 04 单列 | 属于完整发布验收，需独立场景和对应环境。 |

常规路线覆盖 T02、T03、T04、T05、T06、T08、T14 的核心行为。T06 注入由 API 配置单列。单人 SQLite 走查不能替代 PostgreSQL 并发、迁移或真实 OD／模型验收。
