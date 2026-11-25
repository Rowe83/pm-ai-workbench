"use client"

import { AiDock } from "@/components/proto-canvas/ai-dock"
import { appToast } from "@/components/shell/app-toast"
import { interpretAiPatch, type ProtoElement } from "@/lib/proto"
import type { ElementProps } from "@/lib/proto"

type CanvasAiDockProps = {
  open: boolean
  element: ProtoElement | null
  final: boolean
  apiMode: boolean
  pageId: string | null
  onOpen: () => void
  onClose: () => void
  onNlPatch: (
    message: string,
    focusElementId: string,
    pageId: string | null
  ) => Promise<boolean>
  onMockAiPatch: (
    patch: ElementProps,
    summary: string
  ) => void
}

export const CanvasAiDock = ({
  open,
  element,
  final,
  apiMode,
  pageId,
  onOpen,
  onClose,
  onNlPatch,
  onMockAiPatch,
}: CanvasAiDockProps) => (
  <AiDock
    open={open}
    element={element}
    nlDisabled={final}
    nlDisabledTip="已定稿不可改"
    onOpen={onOpen}
    onClose={onClose}
    onSubmit={(message) => {
      if (!element) {
        appToast.info("先选中元素")
        return
      }
      if (final) {
        appToast.info("已定稿", "不可再改")
        return
      }
      if (apiMode) {
        void onNlPatch(message, element.id, pageId)
        return
      }
      const interpreted = interpretAiPatch(
        message,
        element.id,
        element.props
      )
      if (!interpreted) return
      onMockAiPatch(interpreted.patch, interpreted.summary)
    }}
  />
)
