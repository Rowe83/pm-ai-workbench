import type { Dispatch, SetStateAction } from "react"
import {
  runClickActions,
  type CanvasViewState,
  type ProtoDocument,
} from "@/lib/proto"

export const createPreviewActivateHandler = (
  doc: ProtoDocument,
  setView: Dispatch<SetStateAction<CanvasViewState>>
) =>
  (elementId: string) => {
    const el = doc.elements.find((item) => item.id === elementId)
    const actions = el?.interactions?.find((i) => i.trigger === "click")?.actions
    if (!actions?.length) {
      setView((current) => ({ ...current, previewToast: "无交互" }))
      return
    }
    setView((current) => {
      const patch = runClickActions(doc, actions, {
        pageIndex: current.pageIndex,
        uiState: current.uiState,
        previewToast: current.previewToast,
      })
      return { ...current, ...patch }
    })
  }