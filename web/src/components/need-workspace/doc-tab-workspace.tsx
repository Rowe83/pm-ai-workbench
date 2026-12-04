"use client"

import { useCallback, useState } from "react"
import { Button } from "@/components/ui/button"
import { DocDraftCard } from "@/components/need-workspace/doc-draft-card"
import { ApiError } from "@/lib/api"
import { exportNeedDoc } from "@/lib/needs/client"
import { appToast } from "@/components/shell/app-toast"
import { cn } from "@/lib/utils"
import type { NeedApi } from "@/lib/needs"
import type { LatestDocDraftView } from "@/lib/needs/latest-doc"

export type DocTabViewMode = "preview" | "source" | "html"

type DocTabWorkspaceProps = {
  need: NeedApi
  draft: LatestDocDraftView
}

const MODES: { id: DocTabViewMode; label: string }[] = [
  { id: "preview", label: "预览" },
  { id: "html", label: "HTML" },
  { id: "source", label: "源码" },
]

const downloadBlob = (blob: Blob, filename: string) => {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement("a")
  anchor.href = url
  anchor.download = filename
  anchor.rel = "noopener"
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(url)
}

export const DocTabWorkspace = ({ need, draft }: DocTabWorkspaceProps) => {
  const [mode, setMode] = useState<DocTabViewMode>("preview")
  const [busy, setBusy] = useState<"md" | "html" | null>(null)

  const handleExport = useCallback(
    async (format: "md" | "html", openInTab = false) => {
      setBusy(format)
      try {
        const blob = await exportNeedDoc(need.id, format)
        const filename = `${need.id}-prd.${format}`
        if (openInTab && format === "html") {
          const url = URL.createObjectURL(blob)
          window.open(url, "_blank", "noopener,noreferrer")
          window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
          return
        }
        downloadBlob(blob, filename)
      } catch (error) {
        const msg =
          error instanceof ApiError ? error.detail : "导出失败，请稍后重试"
        appToast.error("导出失败", msg)
      } finally {
        setBusy(null)
      }
    },
    [need.id]
  )

  const handleModeClick = (next: DocTabViewMode) => {
    if (next === "html") {
      void handleExport("html", true)
      return
    }
    setMode(next)
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          className="inline-flex rounded-lg border border-border p-0.5"
          role="tablist"
          aria-label="文档查看模式"
        >
          {MODES.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={mode === item.id && item.id !== "html"}
              className={cn(
                "rounded-md px-3 py-1.5 text-[12px] font-medium transition-colors",
                mode === item.id || (item.id === "html" && busy === "html")
                  ? "bg-foreground text-background"
                  : "text-muted-foreground hover:text-foreground"
              )}
              onClick={() => handleModeClick(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 text-[12px]"
            disabled={busy !== null}
            onClick={() => void handleExport("md")}
          >
            下载 .md
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 text-[12px]"
            disabled={busy !== null}
            onClick={() => void handleExport("html")}
          >
            下载 .html
          </Button>
        </div>
      </div>

      {mode === "preview" ? (
        <DocDraftCard
          content={draft.content}
          gaps={draft.gaps}
          status="done"
          draftVersion={draft.draftVersion}
          protoVersion={draft.protoVersion}
          structureWarnings={draft.structureWarnings}
          renderMode="preview"
        />
      ) : (
        <div className="rounded-[10px] border border-border bg-muted/30 p-4">
          <pre
            className="max-h-[min(70vh,640px)] overflow-auto whitespace-pre-wrap break-words font-mono text-[12px] leading-relaxed text-foreground"
            aria-label="Markdown 源码"
          >
            {draft.content}
          </pre>
        </div>
      )}
    </div>
  )
}