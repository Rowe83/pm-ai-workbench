import type { ProtoAction, ProtoDocument, UiState } from "./types"

export const NAVIGATE_MISS_TOAST = "无法跳转"

export type PreviewCtx = {
  pageIndex: number
  uiState: UiState
  previewToast: string | null
}

export type PreviewPatch = Partial<PreviewCtx>

export const runClickActions = (
  doc: ProtoDocument,
  actions: ProtoAction[],
  ctx: PreviewCtx
): PreviewPatch => {
  let pageIndex = ctx.pageIndex
  let uiState = ctx.uiState
  let previewToast = ctx.previewToast
  let pageChanged = false
  let uiChanged = false
  let toastChanged = false

  for (const action of actions) {
    if (action.kind === "navigate") {
      const idx = doc.pages.findIndex((p) => p.id === action.pageId)
      if (idx < 0) {
        previewToast = NAVIGATE_MISS_TOAST
        toastChanged = true
        continue
      }
      pageIndex = idx
      pageChanged = true
      continue
    }
    if (action.kind === "setUiState") {
      uiState = action.uiState
      uiChanged = true
      continue
    }
    if (action.kind === "showToast") {
      previewToast = action.message
      toastChanged = true
    }
  }

  const patch: PreviewPatch = {}
  if (pageChanged) patch.pageIndex = pageIndex
  if (uiChanged) patch.uiState = uiState
  if (toastChanged) patch.previewToast = previewToast
  return patch
}