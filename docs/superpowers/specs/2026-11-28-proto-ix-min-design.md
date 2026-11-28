# Proto-Ix-min：最小可运行交互（预览主路径 + 异常路径）

- **状态**：Accepted（2026-11-28）
- **日期**：2026-11-28
- **父规格 / 程序计划**：[`../plans/2026-11-28-phase1-follow-on.md`](../plans/2026-11-28-phase1-follow-on.md) **W2**  
- **差距专章**：[`2026-11-28-dsl-phase1-gap.md`](./2026-11-28-dsl-phase1-gap.md) §8.5 F06  
- **画布详规**：[`2026-11-05-proto-canvas-design.md`](./2026-11-05-proto-canvas-design.md) §12.4  
- **前置**：Proto-Gen+（FrameTree）、Proto-Edit（不阻塞本波数据模型）  
- **波次**：Proto-Ix-min；**本文件不含实现任务勾选表**  
- **实现计划**：[`../plans/2026-11-28-proto-ix-min.md`](../plans/2026-11-28-proto-ix-min.md)

---

## 0. 波次位置

| 阶段 | 内容 | 本周期 |
|------|------|--------|
| Proto-Edit | tree-patch / Undo / Dock | 已完成 |
| **Proto-Ix-min** | interactions + 画布预览解释器 | **是（W2）** |
| Doc+Gaps / Ver | F09 / F08 | 否（W3/W4） |

### 0.1 已拍板

| 项 | 决定 |
|----|------|
| 动作白名单 | `navigate` · `setUiState` · `showToast` |
| 挂载点 | `elements[].interactions[]`（对齐详规 §12.4） |
| 写入方式 | 本波 **fixture/stub**；无交互编辑面板、不强制 AI 生成 interactions |
| 预览 UX | 画布顶栏 **编辑 \| 预览** + **重置** |
| 架构 | Approach A：FE 预览解释器；无服务端预览会话 API |
| 分享页复用解释器 | 本波可选，不挡验收 |

---

## 1. 目标与非目标

### 1.1 目标

1. DSL：`elements[].interactions[]`（`trigger: "click"` + 白名单 actions）。  
2. stub h5 fixture 带 **主路径**（navigate 跳页）+ **异常路径**（`setUiState("error")` 等）；admin 至少一条可点路径或同构简化。  
3. 画布 **编辑 | 预览**：预览中点击执行交互；禁用 AI 改稿与手改落库；「重置」→ 页 0 + `uiState=default` + 清 toast。  
4. FE `runClickActions` 解释器；编辑改 props 后预览仍读当前 document。  
5. normalize：未知 action 丢弃；`navigate` 目标页不存在 → toast，不改页。

### 1.2 非目标

| 项 | 说明 |
|----|------|
| 交互编辑面板 / AI 生成 interactions | 不做 |
| `openOverlay`、表达式引擎、模拟数据平台 | 不做 |
| 服务端预览会话 / Redis 游标 | 不做 |
| 角色权限模拟、完整事件表 | 不做 |

---

## 2. 架构

```text
编辑模式（现网）
  → 选中 / props / AI dock / PATCH — 不变

预览模式（仅 FE view）
  → 点击叶子若有 interactions
  → runClickActions(doc, actions, ctx)
       navigate → set pageIndex
       setUiState → set uiState
       showToast → set previewToast
  → 重置 → page0 + default + clear toast

持久化
  → 无新 API；interactions 随 document JSONB 读写
  → stub generate 写入带 interactions 的 fixture
```

| 单元 | 职责 |
|------|------|
| `web/src/lib/proto/interactions.ts` | 类型 + `runClickActions` |
| `web/src/lib/proto/types.ts` / `api-doc.ts` | Interaction 类型与 normalize |
| `api/app/agents/proto_fixture.py` | h5（+ 建议 admin）带示例 interactions |
| `phone-stage` / `element-view` / workspace | preview 点击分流；模式切换；重置；toast UI |
| 测试 | fixture 断言；FE 单测解释器（建议） |

---

## 3. 数据模型

### 3.1 Interaction / Action（camelCase）

```text
Interaction
  trigger: "click"              # 本波仅 click
  actions: Action[]             # 顺序执行

Action（互斥 kind）
  { kind: "navigate", pageId: string }
  { kind: "setUiState", uiState: "default" | "empty" | "error" | "loading" }
  { kind: "showToast", message: string }
```

### 3.2 校验与兼容

- generate：**不强制** interactions；若存在则 shape 合法（可选轻量校验）。  
- normalize：非法 / 未知 kind → 丢弃该 action；整段非法 → `interactions` 省略。  
- 旧文档无字段 → 行为与现网一致。  
- PATCH 整文档可携带 interactions（作者可用 API 写入；本波无专用 UI）。

### 3.3 Stub fixture 约定

**H5（必选）：**

- ≥2 pages。  
- 主路径：页 1 某 button `navigate` → 页 2。  
- 异常路径：页 1 另一控件（或同页次按钮）`setUiState("error")`；和/或页 2 提供返回 `navigate` 首页。  
- 可选：某按钮 `showToast` 便于观测。

**Admin（建议）：** 至少 1 条 `navigate` 或 `showToast`，不挡 h5 验收。

---

## 4. 画布预览态（不入库）

| 字段 | 含义 |
|------|------|
| `canvasMode` | `edit` \| `preview` |
| `pageIndex` / `uiState` | 既有；预览中由动作改写 |
| `previewToast` | 最近 `showToast` / 错误提示（可自动消失） |

**预览规则：**

1. 有 `interactions` 的叶子：点击执行，不进入选中/props。  
2. 无 interactions：点击可 no-op 或轻提示。  
3. 禁用：AI dock 提交、结构改、导致 PATCH 的手改。  
4. 四态工具条：可只读跟随 `uiState`，或预览中隐藏手动切换（实现二选一，推荐 **跟随展示、预览中禁用手动切换**）。  
5. 切回编辑：停止执行交互；document 不变。

---

## 5. 错误与验收

### 5.1 运行时（预览）

| 情况 | 行为 |
|------|------|
| `navigate` 页不存在 | toast「无法跳转」；pageIndex 不变 |
| 未知 action | 已在 normalize 丢弃；若漏网则跳过 |
| 空 actions | no-op |

无新 HTTP 错误码。

### 5.2 测试

- pytest：stub h5 document 含合法主/异路径 interactions。  
- FE：`runClickActions` 单测（navigate / setUiState / 坏 pageId）。  
- `tsc --noEmit`。  
- 人工：编辑\|预览冒烟 I1–I5。

### 5.3 验收

| ID | 标准 |
|----|------|
| I1 | stub h5：预览主路径可跳页 |
| I2 | 预览异常路径可达 error（或约定态） |
| I3 | 重置 → 页 0 + default + 清 toast |
| I4 | 编辑改文案后预览仍见新文案 |
| I5 | 编辑态 AI / 手改 / Undo 不回归 |

---

## 6. 与现有文档关系

| 文档 | 关系 |
|------|------|
| follow-on W2 | 本文件为 W2 切片规格 |
| 画布详规 §12.4 | 权威方向；本波白名单为子集 |
| Gen+ / Edit | 同 document；本波不加后端交互 API |
| gap F06 | 最小可运行切片，非完整 Ix |

---

## 7. Spec self-review

| 检查 | 结果 |
|------|------|
| 无实现任务勾选表 | 通过 |
| 三动作 + elements 挂载 + fixture | 通过 |
| 编辑\|预览 + 重置 | 通过 |
| 无服务端预览 API | 通过 |
| 验收可测 | 通过 |

---

## 8. 下一步

1. ~~审阅本文件 → Accepted~~  
2. ~~`writing-plans` → Proto-Ix-min 实现计划~~  
3. Subagent-Driven + Pass 实现 W2（[`../plans/2026-11-28-proto-ix-min.md`](../plans/2026-11-28-proto-ix-min.md)）  
4. 收口后开 W3 Doc+Gaps 或按 follow-on 顺序  
