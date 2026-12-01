"use client"

import type { CanvasMode } from "@/lib/proto"
import { Button } from "@/components/ui/button"

type CanvasModeToolbarProps = {
  canvasMode: CanvasMode
  onEdit: () => void
  onPreview: () => void
  onReset: () => void
}

export const CanvasModeToolbar = ({
  canvasMode,
  onEdit,
  onPreview,
  onReset,
}: CanvasModeToolbarProps) => (
  <div className="flex items-center gap-1" role="group" aria-label="画布模式">
    <Button
      type="button"
      size="sm"
      variant={canvasMode === "edit" ? "default" : "outline"}
      aria-pressed={canvasMode === "edit"}
      className="h-7"
      onClick={onEdit}
    >
      编辑
    </Button>
    <Button
      type="button"
      size="sm"
      variant={canvasMode === "preview" ? "default" : "outline"}
      aria-pressed={canvasMode === "preview"}
      className="h-7"
      onClick={onPreview}
    >
      预览
    </Button>
    <Button
      type="button"
      size="sm"
      variant="outline"
      className="h-7"
      disabled={canvasMode !== "preview"}
      aria-label="重置预览"
      onClick={onReset}
    >
      重置
    </Button>
  </div>
)