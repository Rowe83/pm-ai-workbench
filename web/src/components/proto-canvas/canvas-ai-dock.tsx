"use client"

import { useState } from "react"
import { AiDock } from "@/components/proto-canvas/ai-dock"
import { appToast } from "@/components/shell/app-toast"
import { interpretAiPatch, type ProtoElement } from "@/lib/proto"
import type { ElementProps } from "@/lib/proto"
import {
  isListStructureIntent,
  isStructureIntent,
} from "@/lib/proto/structure-intent"
import { cn } from "@/lib/utils"

export type DockMode = "style" | "structure"

export type TreePatchFocus = {
  focusNodeId?: string
  focusElementId?: string
  pageId: string | null
}

type CanvasAiDockProps = {
  open: boolean
  element: ProtoElement | null
  final: boolean
  apiMode: boolean
  pageId: string | null
  pageHasTree?: boolean
  listFocus?: boolean
  focusNodeId?: string | null
  onOpen: () => void
  onClose: () => void
  onNlPatch: (
    message: string,
    focusElementId: string,
    pageId: string | null
  ) => Promise<boolean>
  onTreePatch: (
    message: string,
    focus: TreePatchFocus
  ) => Promise<boolean>
  onMockAiPatch: (
    patch: ElementProps,
    summary: string
  ) => void
}

const STYLE_CHIPS = [
  "主色换成青绿",
  "这里加个说明文案",
  "字体加粗",
  "文案改成「立即登录」",
  "状态改为已签署",
]

const STRUCTURE_CHIPS = [
  "新增列表项「希瓦小牛」",
  "删除这一项",
  "把这项移到第一",
  "这个块间距大一点",
  "和手机号框对齐",
]

export const CanvasAiDock = ({
  open,
  element,
  final,
  apiMode,
  pageId,
  pageHasTree = false,
  listFocus = false,
  focusNodeId = null,
  onOpen,
  onClose,
  onNlPatch,
  onTreePatch,
  onMockAiPatch,
}: CanvasAiDockProps) => {
  const [mode, setMode] = useState<DockMode>("style")
  const structureBlocked = !pageHasTree
  const activeMode: DockMode =
    mode === "structure" && structureBlocked ? "style" : mode

  const handleSubmit = (message: string) => {
    if (final) {
      appToast.info("已定稿", "不可再改")
      return
    }

    const useStructure =
      pageHasTree &&
      apiMode &&
      (activeMode === "structure" ||
        isStructureIntent(message) ||
        isListStructureIntent(message, listFocus))

    if (useStructure) {
      if (!element && !focusNodeId) {
        appToast.info("先选中元素或区块")
        return
      }
      void onTreePatch(message, {
        ...(focusNodeId ? { focusNodeId } : {}),
        ...(element ? { focusElementId: element.id } : {}),
        pageId,
      })
      return
    }

    if (activeMode === "structure") {
      appToast.info("结构改稿", "需连接后端")
      return
    }

    if (!element) {
      appToast.info("先选中元素")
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
  }

  const nlDisabled =
    final || (activeMode === "structure" && structureBlocked)
  const nlDisabledTip = final
    ? "已定稿不可改"
    : structureBlocked
      ? "当前页无结构树，结构改不可用"
      : undefined

  return (
    <AiDock
      open={open}
      element={element}
      nlDisabled={nlDisabled}
      nlDisabledTip={nlDisabledTip}
      chips={activeMode === "structure" ? STRUCTURE_CHIPS : STYLE_CHIPS}
      requireElement={activeMode === "style"}
      emptyElementTip={
        activeMode === "structure"
          ? "先选中元素或区块，再让我改。"
          : "先选中一个元素，再让我改。"
      }
      onOpen={onOpen}
      onClose={onClose}
      onSubmit={handleSubmit}
      toolbar={
        <div className="flex gap-1 rounded-lg bg-muted/70 p-0.5">
          {(
            [
              ["style", "样式"],
              ["structure", "结构"],
            ] as const
          ).map(([key, label]) => {
            const disabled = key === "structure" && structureBlocked
            return (
              <button
                key={key}
                type="button"
                disabled={disabled}
                aria-label={`AI 改稿模式：${label}`}
                aria-pressed={activeMode === key}
                className={cn(
                  "h-7 flex-1 rounded-md px-2.5 text-[12px]",
                  activeMode === key
                    ? "bg-background font-medium shadow-sm"
                    : "text-muted-foreground",
                  disabled && "cursor-not-allowed opacity-50"
                )}
                onClick={() => {
                  if (disabled) return
                  setMode(key)
                }}
              >
                {label}
              </button>
            )
          })}
        </div>
      }
    />
  )
}
