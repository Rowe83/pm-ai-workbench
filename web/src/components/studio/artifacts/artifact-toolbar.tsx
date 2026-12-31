"use client"

import {
  FileText,
  Maximize2,
  Minimize2,
  PanelsTopLeft,
  Pencil,
  X,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import type { ArtifactRef } from "@/lib/studio/generated"
import { findRefById, kindLabel } from "@/components/studio/artifacts/artifact-logic"

export const ArtifactToolbar = ({
  selectedRef,
  kinds,
  versions,
  fullscreen,
  editable,
  editing,
  onKindChange,
  onSelectRef,
  onEdit,
  onFullscreen,
  onClose,
}: {
  selectedRef: ArtifactRef | null
  kinds: ArtifactRef["kind"][]
  versions: ArtifactRef[]
  fullscreen: boolean
  editable: boolean
  editing: boolean
  onKindChange: (kind: ArtifactRef["kind"]) => void
  onSelectRef: (ref: ArtifactRef) => void
  onEdit: () => void
  onFullscreen?: () => void
  onClose: () => void
}) => {
  const kind = selectedRef?.kind ?? null
  return (
    <div className="flex h-[55px] flex-none items-center gap-1.5 border-b border-border bg-white/90 px-3 text-sm font-semibold">
      {kind === "document" ? (
        <FileText className="size-[18px] text-primary" aria-hidden="true" />
      ) : (
        <PanelsTopLeft className="size-[18px] text-primary" aria-hidden="true" />
      )}
      <select
        aria-label="作品"
        value={kind ?? ""}
        disabled={kinds.length === 0}
        onChange={(event) =>
          onKindChange(event.target.value as ArtifactRef["kind"])
        }
        className="max-w-[150px] cursor-pointer bg-transparent text-sm font-semibold outline-none disabled:cursor-default"
      >
        {kind === null ? <option value="">作品</option> : null}
        {kinds.map((k) => (
          <option key={k} value={k}>
            {kindLabel(k)}
          </option>
        ))}
      </select>
      <select
        aria-label="版本"
        value={selectedRef?.artifactId ?? ""}
        disabled={versions.length === 0}
        onChange={(event) => {
          const target = findRefById(versions, event.target.value)
          if (target) onSelectRef(target)
        }}
        className="cursor-pointer bg-transparent text-sm font-semibold outline-none"
      >
        {selectedRef === null ? <option value="">V</option> : null}
        {versions.map((ref) => (
          <option key={ref.artifactId} value={ref.artifactId}>
            V{ref.version}
          </option>
        ))}
      </select>
      <span className="flex-1" />
      {editable && !editing ? (
        <Button
          type="button"
          size="sm"
          variant="ghost"
          aria-label="编辑文档"
          onClick={onEdit}
        >
          <Pencil className="size-4" aria-hidden="true" />
          编辑文档
        </Button>
      ) : null}
      {onFullscreen ? <Button
        type="button"
        size="icon"
        variant="ghost"
        aria-label={fullscreen ? "退出全屏" : "全屏"}
        title={fullscreen ? "退出全屏" : "全屏"}
        onClick={onFullscreen}
      >
        {fullscreen ? (
          <Minimize2 className="size-4" aria-hidden="true" />
        ) : (
          <Maximize2 className="size-4" aria-hidden="true" />
        )}
      </Button> : null}
      <Button
        type="button"
        size="icon"
        variant="ghost"
        aria-label="关闭预览"
        title="关闭预览"
        onClick={onClose}
      >
        <X className="size-4" aria-hidden="true" />
      </Button>
    </div>
  )
}
