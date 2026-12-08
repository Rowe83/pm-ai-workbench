/** Detect NL that must go to /proto/tree-patch instead of props /patch. */

const ADD_RE =
  /新增|添加|插入|加一[个项行]?|列表里加|加到列表|加个|加一个/

const DELETE_RE = /删除|删掉|去掉|移除|不要这/

const COPY_RE = /复制|拷贝|再来一[个项行]/

const MOVE_RE = /移到|挪到|排到|放到第|调换|上移|下移|置顶|置底/

const LAYOUT_RE =
  /间距|空隙|gap|对齐|排版|布局|padding|margin|更疏|更紧|松一点|紧一点/

const TARGET_RE =
  /列表|一项|一行|条目|区块|布局|按钮|提示|弹窗|标签|底栏|卡片|tab|选项/

export const isStructureIntent = (message: string): boolean => {
  const text = message.trim()
  if (!text) return false
  if (LAYOUT_RE.test(text)) return true
  if (DELETE_RE.test(text) && (TARGET_RE.test(text) || /这[一项行个]|当前|选中/.test(text))) {
    return true
  }
  if (DELETE_RE.test(text) && /项|行|按钮|区块/.test(text)) return true
  if (COPY_RE.test(text)) return true
  if (MOVE_RE.test(text)) return true
  if (ADD_RE.test(text) && TARGET_RE.test(text)) return true
  if (ADD_RE.test(text) && /按钮|提示|弹窗|Alert|Badge|卡片/.test(text)) {
    return true
  }
  return false
}
