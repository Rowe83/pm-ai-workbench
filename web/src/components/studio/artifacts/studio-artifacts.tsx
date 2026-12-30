"use client"

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react"
import { Button } from "@/components/ui/button"
import type { ArtifactRef } from "@/lib/studio/generated"
import { cn } from "@/lib/utils"
import {
  clampWidthPercent,
  evaluateArtifactSwitch,
  findRefById,
  isConflictCode,
  isEditable,
  isJobActive,
  latestRefForKind,
  nextArtifactForKind,
  normalizeSaveError,
  nudgeWidth,
  refLabel,
  shouldForkSave,
  statusLabel,
  stepKindLabel,
  versionOptions,
  widthPercentFromPointer,
  type SaveErrorView,
} from "@/components/studio/artifacts/artifact-logic"
import {
  ArtifactConflictBanner,
  ArtifactDocumentEditor,
  ArtifactSwitchGuard,
} from "@/components/studio/artifacts/document-parts"
import { ArtifactContentView } from "@/components/studio/artifacts/artifact-content"
import { ArtifactToolbar } from "@/components/studio/artifacts/artifact-toolbar"
import type { StudioArtifactsProps } from "@/components/studio/artifacts/types"

type PendingGuard =
  | { kind: "switch"; targetRef: ArtifactRef; external: boolean }
  | { kind: "close" }
  | { kind: "discard-edit" }

export const StudioArtifacts = ({
  mode,
  needId,
  selectedRef,
  visibleRefs,
  job,
  onSelect,
  onClose,
  onStop,
  onSave,
  onDirtyChange,
  artifactDetail,
  previewUrl,
  detailLoading,
  detailError,
  onRetry,
  onReloadLatest,
  revision,
  initialWidthPercent,
  onWidthChange,
  className,
}: StudioArtifactsProps) => {
  const [widthPercent, setWidthPercent] = useState(() =>
    clampWidthPercent(initialWidthPercent ?? 62)
  )
  const [fullscreen, setFullscreen] = useState(false)
  const [editing, setEditing] = useState(false)
  const [markdown, setMarkdown] = useState("")
  const [savedMarkdown, setSavedMarkdown] = useState("")
  const [editRef, setEditRef] = useState<ArtifactRef | null>(null)
  const [pendingGuard, setPendingGuard] = useState<PendingGuard | null>(null)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<SaveErrorView | null>(null)
  const [conflict, setConflict] = useState<SaveErrorView | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const draggingRef = useRef(false)
  const previousRefId = useRef<string | null>(selectedRef?.artifactId ?? null)

  const safeRefs =
    selectedRef &&
    !visibleRefs.some((ref) => ref.artifactId === selectedRef.artifactId)
      ? [selectedRef, ...visibleRefs]
      : visibleRefs
  const kinds = Array.from(new Set(safeRefs.map((ref) => ref.kind)))
  const kind = selectedRef?.kind ?? null
  const versions = kind ? versionOptions(safeRefs, kind) : []
  const historical = (() => {
    if (!selectedRef) return null
    const latest = latestRefForKind(safeRefs, selectedRef.kind)
    return latest && latest.version > selectedRef.version ? latest : null
  })()
  const editable = mode === "author" && isEditable(mode, selectedRef)
  const dirty = editing && markdown !== savedMarkdown
  const detail =
    artifactDetail && selectedRef && artifactDetail.artifactId === selectedRef.artifactId
      ? artifactDetail
      : artifactDetail && editing
        ? artifactDetail
        : null
  const activeJob = isJobActive(job) ? job : null

  useEffect(() => {
    onDirtyChange?.(dirty)
  }, [dirty, onDirtyChange])

  useEffect(() => {
    const nextId = selectedRef?.artifactId ?? null
    if (previousRefId.current === nextId) return
    previousRefId.current = nextId
    if (editing && markdown !== savedMarkdown && editRef) {
      if (selectedRef) {
        setPendingGuard({ kind: "switch", targetRef: selectedRef, external: true })
      }
      return
    }
    setEditing(false)
    setEditRef(null)
    setSaveError(null)
    setConflict(null)
    setNotice(null)
  }, [selectedRef, editing, markdown, savedMarkdown, editRef])

  const clearEditing = useCallback(() => {
    setEditing(false)
    setEditRef(null)
    setMarkdown("")
    setSavedMarkdown("")
    setSaveError(null)
    setConflict(null)
    setNotice(null)
  }, [])

  const applyWidth = (next: number) => {
    const clamped = clampWidthPercent(next)
    setWidthPercent(clamped)
    onWidthChange?.(clamped)
  }

  const startEdit = () => {
    if (!editable || !selectedRef || !artifactDetail) return
    const initial = artifactDetail.markdown ?? ""
    setMarkdown(initial)
    setSavedMarkdown(initial)
    setEditRef(selectedRef)
    setEditing(true)
    setSaveError(null)
    setConflict(null)
    setNotice(null)
  }

  const requestSelect = (targetRef: ArtifactRef) => {
    const decision = evaluateArtifactSwitch({
      selectedRef,
      targetRef,
      editing,
      markdown,
      savedMarkdown,
    })
    if (decision.action === "confirm") {
      setPendingGuard({ kind: "switch", targetRef, external: false })
      return
    }
    if (targetRef.artifactId === selectedRef?.artifactId) return
    if (editing && dirty) return
    clearEditing()
    onSelect(targetRef)
  }

  const handleKindChange = (nextKind: ArtifactRef["kind"]) => {
    const target = nextArtifactForKind(safeRefs, selectedRef?.kind ?? nextKind, nextKind)
    if (target) requestSelect(target)
  }

  const performSave = async (fork: boolean, expectedRevision: number) => {
    if (!onSave || !editRef) return
    if (!markdown.trim()) {
      setNotice("文档不能为空")
      return
    }
    setSaving(true)
    setSaveError(null)
    try {
      await onSave({
        markdown,
        baseDocId: editRef.artifactId,
        expectedRevision,
        fork,
      })
      setSavedMarkdown(markdown)
      clearEditing()
    } catch (error) {
      const normalized = normalizeSaveError(error)
      if (isConflictCode(normalized.code)) {
        setConflict(normalized)
      } else {
        setSaveError(normalized)
      }
    } finally {
      setSaving(false)
    }
  }

  const handleSave = () => {
    if (!editRef) return
    void performSave(
      shouldForkSave(editRef, safeRefs),
      revision ?? 0
    )
  }

  const handleFork = () => {
    if (!editRef || !conflict) return
    void performSave(true, conflict.currentRevision ?? revision ?? 0)
  }

  const handleReloadLatest = () => {
    setConflict(null)
    clearEditing()
    if (onReloadLatest) onReloadLatest()
    else onRetry?.()
  }

  const handleKeepEditing = () => {
    if (pendingGuard?.kind === "switch" && pendingGuard.external && editRef) {
      onSelect(editRef)
    }
    setPendingGuard(null)
  }

  const handleDiscardAndSwitch = () => {
    const guard = pendingGuard
    setPendingGuard(null)
    if (!guard) return
    if (guard.kind === "switch") {
      clearEditing()
      if (!guard.external) onSelect(guard.targetRef)
      return
    }
    if (guard.kind === "close") {
      clearEditing()
      onClose()
      return
    }
    clearEditing()
  }

  const handleClose = () => {
    if (dirty) {
      setPendingGuard({ kind: "close" })
      return
    }
    onClose()
  }

  const handleCancelEdit = () => {
    if (dirty) {
      setPendingGuard({ kind: "discard-edit" })
      return
    }
    clearEditing()
  }

  const handlePointerMove = (event: React.PointerEvent) => {
    if (!draggingRef.current) return
    const parent = rootRef.current?.parentElement
    if (!parent) return
    const rect = parent.getBoundingClientRect()
    const percent = widthPercentFromPointer({
      clientX: event.clientX,
      containerLeft: rect.left,
      containerWidth: rect.width,
    })
    if (percent !== null) applyWidth(percent)
  }

  const handleSeparatorKey = (event: React.KeyboardEvent) => {
    if (event.key === "ArrowLeft") {
      event.preventDefault()
      applyWidth(nudgeWidth(widthPercent, 2))
    } else if (event.key === "ArrowRight") {
      event.preventDefault()
      applyWidth(nudgeWidth(widthPercent, -2))
    }
  }

  const guardLabel =
    pendingGuard?.kind === "switch"
      ? refLabel(pendingGuard.targetRef)
      : pendingGuard?.kind === "close"
        ? "关闭预览"
        : "放弃当前编辑"

  const staleReasons = (detail?.staleReasons ?? selectedRef?.staleReasons ?? []).filter(
    Boolean
  )

  const overlay = fullscreen || mode === "reader"

  return (
    <section
      ref={rootRef}
      data-testid="studio-artifacts"
      data-mode={mode}
      data-need-id={needId}
      className={cn(
        "relative flex min-h-0 flex-none flex-col border-l border-border bg-[#f2f5fb]",
        overlay
          ? "fixed inset-0 z-50 w-full border-l-0"
          : "max-md:fixed max-md:inset-0 max-md:z-40 w-full md:w-[var(--studio-pane-width)]",
        className
      )}
      style={overlay ? undefined : { "--studio-pane-width": `${widthPercent}%` } as CSSProperties}
    >
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="调整作品区宽度"
        aria-valuemin={32}
        aria-valuemax={78}
        aria-valuenow={Math.round(widthPercent)}
        tabIndex={0}
        onPointerDown={(event) => {
          draggingRef.current = true
          event.currentTarget.setPointerCapture?.(event.pointerId)
        }}
        onPointerMove={handlePointerMove}
        onPointerUp={() => {
          draggingRef.current = false
        }}
        onPointerCancel={() => {
          draggingRef.current = false
        }}
        onKeyDown={handleSeparatorKey}
        className={cn("absolute inset-y-0 left-[-3px] z-10 hidden w-[6px] cursor-col-resize hover:bg-primary/30", !overlay && "md:block")}
      />
      <ArtifactToolbar
        selectedRef={selectedRef}
        kinds={kinds}
        versions={versions}
        fullscreen={fullscreen}
        editable={editable}
        editing={editing}
        onKindChange={handleKindChange}
        onSelectRef={requestSelect}
        onEdit={startEdit}
        onFullscreen={mode === "reader" ? undefined : () => setFullscreen((value) => !value)}
        onClose={handleClose}
      />

      {activeJob ? (
        <div
          data-testid="artifact-job-status"
          className="flex flex-none items-center gap-2 border-b border-border bg-accent/60 px-3 py-2 text-[13px] text-foreground"
        >
          <span className="size-2 animate-pulse rounded-full bg-primary" aria-hidden="true" />
          <span className="flex-1">
            {statusLabel(activeJob.status)}
            {(() => {
              const runningStep = activeJob.steps?.find(
                (step) => step.status === "running"
              )
              return runningStep ? ` · ${stepKindLabel(runningStep.kind)}` : ""
            })()}
          </span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            aria-label={activeJob.status === "queued" ? "撤回" : "停止"}
            onClick={onStop}
          >
            {activeJob.status === "queued" ? "撤回" : "停止"}
          </Button>
        </div>
      ) : null}

      <div className="relative min-h-0 flex-1 overflow-auto p-4 md:p-5">
        {pendingGuard ? (
          <ArtifactSwitchGuard
            targetLabel={guardLabel}
            onKeepEditing={handleKeepEditing}
            onDiscardAndSwitch={handleDiscardAndSwitch}
          />
        ) : null}

        {selectedRef !== null && editing && detail ? (
          <div className="flex min-h-full flex-col">
            {conflict ? (
              <ArtifactConflictBanner
                error={conflict}
                canFork={Boolean(onSave)}
                canReload={Boolean(onReloadLatest || onRetry)}
                onFork={handleFork}
                onReload={handleReloadLatest}
                onKeepEditing={() => setConflict(null)}
              />
            ) : null}
            {saveError ? (
              <div
                role="alert"
                className="mb-3 rounded-[9px] border border-destructive/30 bg-destructive/10 px-3 py-2 text-[13px]"
              >
                保存失败：{saveError.message}
              </div>
            ) : null}
            {notice ? (
              <div
                role="status"
                className="mb-3 rounded-[9px] bg-accent px-3 py-2 text-[13px] text-accent-foreground"
              >
                {notice}
              </div>
            ) : null}
            <ArtifactDocumentEditor
              markdown={markdown}
              saving={saving}
              canSave={Boolean(onSave)}
              onChange={setMarkdown}
              onSave={handleSave}
              onCancel={handleCancelEdit}
            />
          </div>
        ) : (
          <ArtifactContentView
            selectedRef={selectedRef}
            detail={detail}
            detailLoading={detailLoading}
            detailError={detailError}
            previewUrl={previewUrl}
            safeRefs={safeRefs}
            staleReasons={staleReasons}
            historical={historical}
            onRetry={onRetry}
          />
        )}
      </div>
    </section>
  )
}
