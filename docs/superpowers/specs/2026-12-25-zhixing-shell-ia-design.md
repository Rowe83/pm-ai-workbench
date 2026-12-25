# 知行壳与信息架构

- **状态**：Accepted（2026-12-25）
- **日期**：2026-12-25
- **实现计划**：[`../plans/2026-12-25-zhixing-shell-ia.md`](../plans/2026-12-25-zhixing-shell-ia.md)
- **视觉源**：[`docs/prototype-combined/`](../../prototype-combined/)（Aurora 2.3）
- **后续子项目**（本规格不覆盖）：业务空间与依据/进展真数据；Open Design 替换原型生成与画布

---

## 0. 已拍板

| 议题 | 决定 |
|------|------|
| 总改造拆分 | 三份子项目：① 知行壳与信息架构 ② 业务空间与需求补齐 ③ Open Design 替换原型 |
| 本轮范围 | 视觉 + 新导航与信息架构；业务空间占位 |
| 已有能力 | 保留四模式聊需求、知识库检索、需求工作区、文档/交付、Proto DSL 画布；只换视觉并改 IA |
| 待判断 | 现有收集箱能力搬进「我的需求 · 待判断」，换成新视觉 |
| 需求页签 | 保留结论 / UI 设计 / 图 / 需求文档 / 交付包；新增依据、进展占位 |
| 原型入口 | 本轮保留 `/design/:id` Proto DSL 画布 |
| 首页 | Aurora 视觉；区块仍为继续 / 待办 / 工具台 |
| 品牌 | 侧栏、标题、文案统一为「知行」 |
| 落地 | 方案 A：Aurora 令牌写入 Tailwind/shadcn，壳层先行，按页换肤 |
| 非目标 | Open Design、业务空间真功能、判断抽屉、首页改「今日关注」、文档改从 HTML 生成 |

---

## 1. 目标与非目标

### 1.1 目标

1. 打开应用即可认出知行：品牌、Aurora 侧栏与主色、五项主导航。
2. 收集箱与需求池合并为「我的需求」，待判断能力不回退。
3. 旧书签 `/inbox`、`/make` 可到达新列表；`/make/:id` 工作区与画布仍可用。
4. 现有对话、知识库、文档、交付、画布能力保持可走查。

### 1.2 非目标

- 接入 Open Design，或隐藏/替换现有画布。
- 业务空间接入、全景图、规则、版本、问答。
- 依据/进展真数据，或新原型「判断线索」抽屉。
- 首页改为新原型「今日关注」三卡片。
- 重写 `docs/需求设计.md` 全量（本轮只改仓库入口指针，全量产品说明放到后续）。
- 后端新表、GitLab 连接器、飞书真同步。

---

## 2. 信息架构与路由

### 2.1 侧栏

主导航：

| 标签 | 路径 | 角标 |
|------|------|------|
| 首页 | `/today` | 无 |
| 聊需求 | `/think` | 无 |
| 业务空间 | `/space` | 无 |
| 我的需求 | `/needs` | 待判断条数；为 0 时隐藏 |
| 知识库 | `/library` | 无 |

底部：搜索（⌘K）、帮助、设置 `/settings`、当前用户。Logo 文案为「知」+「知行」。

`/make/:id` 与 `/design/:id` 高亮「我的需求」。`/think/:id` 高亮「聊需求」。

### 2.2 新路由

| 路径 | 行为 |
|------|------|
| `/needs` | 我的需求。无 `tab` 或 `tab=pending` → 待判断；`tab=confirmed` → 已确认。其它 `tab` 值回落到待判断。 |
| `/space` | 业务空间占位页 |

### 2.3 兼容跳转

| 旧路径 | 新路径 |
|--------|--------|
| `/inbox` | `/needs?tab=pending` |
| `/make`（无 id 的列表页） | `/needs?tab=confirmed` |

`/make/:id` 保持不变。现有 `?tab=decision|ui|diagram|doc|pkg` 继续有效；本轮新增 `?tab=evidence|progress`。页面标题：`知行`。

### 2.4 全站链接

面包屑、首页待办、搜索索引、知识库引用、工作区「回需求池」等，凡指向 `/inbox` 或需求列表 `/make` 的入口改为 `/needs` 对应页签。需求详情仍链到 `/make/:id`。

---

## 3. 视觉令牌与外壳

视觉源：`docs/prototype-combined/aurora.css`。把颜色、圆角、间距写入 `web/src/app/globals.css` 与 Tailwind 主题。页面继续用 Tailwind 原子类。禁止把原型 CSS 整文件搬进 `web/`，禁止新增 CSS Modules。

外壳约定：

- 背景：`#fcfdff` + 右上浅蓝径向高光。
- 正文约 15px；主色 `#275ce6`；主按钮品牌蓝底白字。
- 侧栏宽约 232px，浅蓝渐变底；选中 `#e0eaff` / `#144edc`。
- 我的需求角标：浅蓝底 `#dfe9fd`、字色 `#2a54cc`。
- 卡片圆角约 18px，按钮圆角约 10px。
- 内容区取消旧「右侧圆角浮层」，主栏透明底；页面最大宽度约 1160px。
- 焦点环沿用 Aurora：`outline: 3px solid #8096ff`。

验收以「与新原型同一套知行视觉」为准，不要求逐条自定义 CSS 像素对齐。

画布、分享页套同一套令牌。画布不改 Proto DSL 编辑、生成、定稿行为。

---

## 4. 页面行为

### 4.1 首页 `/today`

保留问候、继续、待办、工具台。待办里原「收集箱」跳到 `/needs?tab=pending`。只换 Aurora 排版与按钮。

### 4.2 聊需求 `/think`、`/think/:id`

四模式、抽屉、挑点、挂需求、检索注入全部保留。只换视觉。

### 4.3 我的需求 `/needs`

页头：面包屑、标题「我的需求」、副文案说明未确认问题停在待判断。操作：录入反馈、新建需求。

页签：

- **待判断**：复用现有收集箱列表与操作（打标、去重提示、重算 RICE、去聊需求、录入）。列表区不再使用「收集箱」标题。侧栏角标 = `mockDb.inbox.length`。
- **已确认**：复用现有 `MakeList`（mock + needs API 合并、归档、删除）。列表区不再使用「需求池」作为页标题；页头由「我的需求」统一提供。

`/needs` 读取 `searchParams.tab` 切换页签。单文件超过 500 行时拆成 `needs-view`、`needs-pending`、`needs-confirmed`。

### 4.4 业务空间 `/space`

占位页：标题「业务空间」、说明「先接入项目，再查规则、版本和依据」、空态、下一步文案。无「接入项目」真流程，不链到 GitLab。本轮不建 `/space/intake`、`/space/:id`。

### 4.5 需求工作区 `/make/:id`

会话主页保留历史轮次、消息流、命令条、右侧产物栏。面包屑「需求池」改为「我的需求」，返回列表到 `/needs?tab=confirmed`。

深视图页签顺序：

1. 结论 `decision`
2. 依据 `evidence`（占位）
3. 进展 `progress`（占位）
4. UI 设计 `ui`
5. 图 `diagram`
6. 需求文档 `doc`
7. 交付包 `pkg`

依据、进展占位文案：「后续接入业务空间后在此展示」，并提供回到会话的入口。不编造进展表或依据条目。

Mock 需求：扩展 `DeepTabKey` 与 `make/[id]/page.tsx` 的 `isDeepTab`，使 `evidence`、`progress` 进入 `DeepTabs`。

API 需求：`ApiNeedWorkspace` 在 `tab=evidence` 或 `tab=progress` 时渲染同一套占位，避免未知 tab 静默回到会话。其它已有 API tab 行为不变。

### 4.6 知识库、设置、分享、画布

能力不变，换肤。设置页副文案可注明业务空间接入尚未接通。

### 4.7 搜索

⌘K 保留。收集箱分组改名为「待判断」，href 改为 `/needs?tab=pending`。业务空间占位不进索引。需求、对话、结论、知识条目索引规则不变。

---

## 5. 组件与文件

| 路径 | 职责 |
|------|------|
| `web/src/app/globals.css` | Aurora 令牌 |
| `web/src/app/layout.tsx` | 标题「知行」 |
| `web/src/components/shell/sidebar.tsx` | 新导航、品牌、角标 |
| `web/src/components/shell/shell-chrome.tsx` | 外壳底色与主栏 |
| `web/src/components/shell/shell-page.tsx` | 页面宽度与内边距 |
| `web/src/app/(shell)/needs/page.tsx` | 我的需求 |
| `web/src/components/needs/needs-view.tsx` | 页签容器（新建） |
| `web/src/app/(shell)/space/page.tsx` | 业务空间占位 |
| `web/src/app/(shell)/inbox/page.tsx` | 重定向到待判断 |
| `web/src/app/(shell)/make/page.tsx` | 重定向到已确认 |
| `web/src/components/inbox/inbox-view.tsx` | 待判断复用；可被 needs 引用 |
| `web/src/components/need-workspace/make-list.tsx` | 已确认复用 |
| `web/src/components/need-workspace/deep-tabs.tsx` | 新页签 + 占位 |
| `web/src/components/need-workspace/api-need-workspace.tsx` | API 需求占位 tab |
| `web/src/lib/mock/search.ts` | 待判断分组与 href |
| `web/src/lib/mock/db.ts` | 首页待办 href |
| `README.md`、`.cursorrules`、`.gitignore` 注释 | 交互源改为 `docs/prototype-combined/`；Open Design 与业务空间仍指向后续规格 |

`InboxView` 由 `/needs` 待判断引用，可增加 `embedded` 以免重复页头；`/inbox` 只做 redirect。`MakeList` 同样由已确认页签引用，页头不重复。

---

## 6. 数据

本轮不新增 API 与数据表。

- 待判断：前端 mock 收集箱。
- 已确认：现有 needs API + mock 合并。
- 依据/进展：无数据，只占位。
- 业务空间：无数据。

---

## 7. 错误与空态

- `/needs` 无待判断：空态 + 录入反馈。
- 已确认列表加载失败：沿用现有「需求列表加载失败」文案与重试。
- `/space`：固定占位，不请求接口。
- 依据/进展：固定占位，不请求接口。
- 未知 `/needs?tab=`：当作待判断。

---

## 8. 测试

- 更新 `web/src/lib/mock/search.test.ts`：待判断命中 href 为 `/needs?tab=pending`，分组名不再是「收集箱」。
- 新增 needs 页签解析单测：缺省/`pending`/`confirmed`/非法值。
- 现有 `cd web && npm test` 回归。
- 浏览器走查：侧栏五项、品牌、`/inbox` 与 `/make` 跳转、待判断打标与去聊需求、已确认进 `/make/:id`、依据/进展占位、原页签、聊需求、知识库、`/design/:id` 画布、`/space` 占位。
- 后端本轮不跑新接口；现有 pytest 无需为本轮改契约。

---

## 9. 工程约束

- TypeScript 严格模式，禁止 `any`。
- 样式只用 Tailwind + 现有 shadcn。
- 单文件不超过 500 行。
- 不改 `AiGatewayAdapter`。
- 实现按计划微任务推进，每项完成后停下等确认。

---

## 10. 实现切片（计划阶段再拆任务）

1. Aurora 令牌、外壳、侧栏品牌与导航
2. `/needs`、`/space`、旧路由重定向、全站链接
3. 待判断/已确认能力接入与搜索、首页待办
4. 需求深视图依据/进展占位（mock + API）
5. 其余页面换肤、仓库入口指针、测试与走查
