# 存量回归修复交接：proto tree-patch 列表操作三个基线失败测试

- 日期：2026-12-30
- 分支：20261230_feature_知行统一创作（修复未提交，与并行开发成果同处工作区）
- 影响文件：仅 `api/app/agents/proto_fixture.py`（本次 diff +14/-9 行）
- 测试文件：未改动（三个失败测试编码的是已确认产品行为，见下文）

## 一、根因

### 1.1 现象

`api/tests/test_proto_edit.py` 三个测试在基线 a3bc462（不含当日未提交改动）即失败：

| 测试 | 失败点 | 直接原因 |
| --- | --- | --- |
| test_tree_patch_deletes_list_item | `assert len(before_items) >= 2`（实为 1） | proto generate 后 pages[1] 树中 children 可达的 ListItem 只剩 1 个（`n-home-item-2` 返回登录） |
| test_tree_patch_moves_list_item_to_first | 同上 | 同上 |
| test_tree_patch_adds_list_item_without_replacing | tree-patch 返回 422 `PROTO_TREE_INVALID` | `_stub_add_list_item` → `find_list_near_focus` → `find_first_list` 在全树找不到 `type == "List"` 的节点 → `raise ValueError("no List to append")` → `proto_service.tree_patch` 捕获后转 `ProtoTreeInvalid` |

### 1.2 破坏提交：2181c25（feat(proto): add D2 Phase 3 types variants sanitize and stub，2026-12-10）

该提交升级 h5 stub 首页时，把

```
n-home-list (List)
├─ n-home-item-1 ListItem 我的任务
└─ n-home-item-2 ListItem 返回登录
```

整体改写为带四态 stateVariants 的 Container：

```
n-home-agreements (Container)
├─ stateVariants.default.children: [AgreementRow, n-home-item-1 ListItem 我的任务]
├─ stateVariants.empty/error/loading: [StateBanner / Skeleton…]
└─ children: [n-home-item-2 ListItem 返回登录]
```

由此产生两个破坏：全树不再存在 `List` 节点（add 无目标）；`children` 可达的 ListItem 从 2 个降为 1 个（delete/move 前置断言失败）。

### 1.3 实证证据（调查均在 /tmp 独立 worktree 进行，复用基线 uv 环境）

| 检查点 | 命令 | 结果 |
| --- | --- | --- |
| 48c9968（2181c25 之前，已含 33f6fa1、48c9968 两个可疑提交） | `pytest tests/test_proto_edit.py -q` | **9 passed** |
| 2181c25 | 同上 | **3 failed, 6 passed**（恰好同三个测试） |
| a3bc462（当前基线，/tmp/pmaw-baseline-check） | 同上 | 3 failed, 6 passed |
| 2181c25 的 fixture diff | `git show 2181c25 -- api/app/agents/proto_fixture.py` | 可见 `n-home-list`（List）被删除、ListItem 移入 stateVariants 的完整 diff |

排除项：33f6fa1「insert AgreementRow for agreement adds」与 48c9968「address D2 Phase 2 final review important issues」只改 `proto_tree_patch_agent.py` / `proto_tree_ops.py`，不触碰 fixture；48c9968 上测试全绿已实证排除。

### 1.4 意图冲突裁决（按任务约定说明）

D2 Phase 3 设计文档（`docs/superpowers/specs/2026-12-08-proto-dsl-d2-phase3-design.md`）：

- 4.3 Stub 要求「**Container（或 List 区）** 带 `stateVariants` 四态」——四态载体允许是 Container 或 List，未要求消灭 List 节点；
- 验收第 5 条明确「**Phase 1–2 回归：pytest** + 相关 vitest + tsc；旧稿无 variants 仍可开」。

即 2181c25 的 stub 重写违反了自身规格的验收项（pytest 未保持全绿），属于该提交的执行疏漏而非设计意图。三个测试编码的列表增删移能力（3692d43、8543b47、861a001 落地的功能）是已确认产品行为，不是过时断言。修复以两全为目标：保留四态 variants 演示（提交意图），同时恢复列表操作所需的数据结构（规格验收要求）。

## 二、修复说明

只改 `api/app/agents/proto_fixture.py` 的 `_h5_document`（h5 stub 首页卡片），共三处：

1. **恢复 2181c25 之前的 `n-home-list`（List）节点**，置于四态 Container 之后、卡片末尾（即被删前的原位置）。节点 id、type、layout、两个 ListItem（`n-home-item-1` 我的任务、`n-home-item-2` 返回登录）按被删除的原节点内容照搬，使 `find_first_list` 重新可用、children 可达 ListItem 恢复为 2 个。
2. **四态 Container（`n-home-agreements`）原样保留**（default/empty/error/loading 四态、StateBanner、Skeleton、guide Modal、CheckboxRow 等 Phase 3 演示不受影响），仅做两处清理：
   - 移除其 base `children` 中游离的 `n-home-item-2`（返回登录）：该内容已由 List 承载，保留会与 List 重复标签（delete 测试按标签断言会冲突）并造成节点 id 撞车；
   - 移除 `stateVariants.default.children` 中重复的 `n-home-item-1`（我的任务），default 态只留协议行。原因：AI 列表操作只改 base children；若 default 变体也挂任务项，删除/移动后变体内容会滞留过期——canvas 将来接入 `resolveNodeForUiState` 渲染后会显示已删除的项，属于必须规避的内容陷阱。
3. 登录页、admin stub、elements 清单、页脚、Modal 等其余结构全部未动。

不修改测试文件的理由：三个测试断言的正是 Phase 3 规格验收第 5 条要求保持可用的行为（pytest 回归绿），根因在生成侧数据结构，而非测试过时。

## 三、测试证据（实际运行输出）

均在主工作区 `api/` 下执行：

```
$ uv run --extra dev pytest tests/test_proto_edit.py -q
9 passed, 1 warning in 0.24s          # 修复前：3 failed, 6 passed

$ uv run --extra dev pytest tests/ -q
282 passed, 1 warning in 3.72s        # 修复前：279 passed + 3 failed

$ uv run --extra dev pytest tests/test_proto_d2_phase3.py tests/test_proto_d2_phase2.py \
    tests/test_proto_agreement_add.py tests/test_proto_gen_plus.py -q
19 passed, 1 warning in 0.14s         # 与本次改动直接相关的约束测试
```

调查期对照证据（/tmp 独立 worktree，见 1.3 表格）：48c9968 → 9 passed；2181c25 → 3 failed, 6 passed；a3bc462 → 3 failed, 6 passed。

## 四、风险与回退

- **影响面**：仅 stub 网关模式（`PM_AI_GATEWAY_MODE=stub`）下 h5 演示文档的首页卡片结构；live 模式走 LLM 生成不受影响；admin stub、登录页未动。
- **可见差异**：stub 首页卡片在四态协议区下方多出一个真实任务 List；四态区 default 态不再重复显示「我的任务」（该项改由 List 承载）。当前基线 web 画布尚未把 `resolveNodeForUiState` 接入渲染组件，本修复不改变画布现有显示逻辑。
- **回退动作**：`git checkout -- api/app/agents/proto_fixture.py` 即可整体撤销本次修复（三个测试会回到失败状态）。注意本修复是对 2181c25 遗留验收缺口的补全（该提交自身的验收第 5 条要求 pytest 全绿），回退会重新违反 Phase 3 规格验收项，不建议。
- **遗留提示（本次未处理，避免扩大改动面）**：tree-patch 各操作（增/删/移/复制）只同步节点 base children，不会同步节点自身或祖先的 `stateVariants`。若后续 canvas 接入 variants 渲染，需要设计「操作同步变体」或明确「variants 仅作演示态」的规则；本次通过把 variants 与操作目标拆到不同节点（Container 演示、List 承载）来规避该陷阱。
- **提交纪律**：按任务约束未执行 git commit/push；修复以未提交改动形式留在当前分支，等待操作人确认提交。
