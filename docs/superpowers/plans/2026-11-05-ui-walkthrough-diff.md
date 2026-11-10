# 次序 1 · UI 走查差异清单（U.8）

对照：`docs/prototype-workbuddy/` 主路径  
实现：`web/` Next.js Mock UI（`feat/p0-implement`）  
日期：2026-11-05

## 主路径点通结果

| 步骤 | 路由 / 入口 | 结果 |
|------|-------------|------|
| 今日 | `/today` | 200 · 继续做 / 待办 / 工具架 |
| 聊需求 | `/think` → `/think/t1` | 307→线程 · 左右分栏 · solo Mock |
| 需求工作区 | `/make` → `/make/d1` | 200 · 会话 + 产物栏 |
| 画布 | `/design/d1` | 200 · 探索稿 / orphan / AI dock |
| 文档 Tab | `/make/d1?tab=doc` | 200 · 缺口列表（d1 未出文档时空态正确） |
| 分享 | `/share/d3`（已交付）· `/share/d1` | 200 · 产物栏 / 交付包 Tab 可进 |
| 知识库 | `/library` | 200 · 左栏分组 + 类型筛 + 搜索 |

辅助页：`/inbox` `/settings` `/make/d1?tab=decision|proto|pkg` `/design/d2`（无原型空态）均为 200。

**阻断项：无。** 已人审确认 **「次序 1 · UI 可走查」Pass**（2026-11-05）。

## 与原型差异（非阻断）

1. **无静态原型站嵌入**：按计划用 Next + Mock 重做，不 iframe `prototype-workbuddy`。
2. **Think 仅 solo**：辩论 / 专家团 / 多模型入口未做（P0 约束）。
3. **业务动作多为 Mock / toast**：飞书真连、上传、跳原文、打包下载、AiGateway 测试等属 Wave K / D+。
4. **知识库条目少于原型**：Mock 裁剪业务线与条目；布局与交互对齐。
5. **画布不做**：分支 / 手绘 / L3 可交互 / Quant-UX（画布详设 P0 列外）。
6. **交付包 Tab**：文案级就绪态 + 分享入口；无真实 zip / MCP 包。
7. **视觉 token**：shadcn/Tailwind；品牌紫仍出现在 Logo / 部分 Mock 主色（对齐原型数据，非新主题）。
8. **⌘K**：Shell 内可用；画布 / 分享全屏页未挂全局搜索（可接受）。

## 建议人审抽查

1. `/today` → 继续「登录改版」→ 工作区说「生成原型」→ 打开画布 → 定稿 → 出文档 → 交付包 Tab → 分享页  
2. `/library` 切设计系统 / 历史需求  
3. ⌘K 搜「登录」跳转  
