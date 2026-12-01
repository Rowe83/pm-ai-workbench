"use client"

import { Button } from "@/components/ui/button"
import type { UiState } from "@/lib/proto"

type PreviewToastProps = {
  message: string | null
}

export const PreviewToast = ({ message }: PreviewToastProps) => {
  if (!message) return null
  return (
    <p
      role="status"
      className="mt-2 rounded-md bg-zinc-900/90 px-3 py-1.5 text-xs text-white"
    >
      {message}
    </p>
  )
}

type CanvasUiStateToolbarProps = {
  uiState: UiState
  previewLocked: boolean
  onUiStateChange: (uiState: UiState) => void
}

const UI_STATE_OPTIONS: ReadonlyArray<readonly [UiState, string]> = [
  ["default", "默认"],
  ["empty", "空"],
  ["error", "错"],
  ["loading", "载"],
]

export const CanvasUiStateToolbar = ({
  uiState,
  previewLocked,
  onUiStateChange,
}: CanvasUiStateToolbarProps) => (
  <div className="mt-3.5 flex gap-1.5">
    {UI_STATE_OPTIONS.map(([key, label]) => (
      <Button
        key={key}
        type="button"
        size="sm"
        variant={uiState === key ? "default" : "outline"}
        className="h-7"
        disabled={previewLocked}
        onClick={() => onUiStateChange(key)}
      >
        {label}
      </Button>
    ))}
  </div>
)