"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { CanvasAiDock } from "@/components/proto-canvas/canvas-ai-dock"
import { CanvasModeToolbar } from "@/components/proto-canvas/canvas-mode-toolbar"
import { CanvasRightPanel } from "@/components/proto-canvas/canvas-right-panel"
import { CanvasWorkspaceSheets } from "@/components/proto-canvas/canvas-workspace-sheets"
import { PhoneStage } from "@/components/proto-canvas/phone-stage"
import { PreflightPanel } from "@/components/proto-canvas/preflight-panel"
import { useCanvasPreflight } from "@/components/proto-canvas/use-canvas-preflight"
import {
  CanvasUiStateToolbar,
  PreviewToast,
} from "@/components/proto-canvas/preview-stage-chrome"
import { useCanvasProto } from "@/components/proto-canvas/use-canvas-proto"
import { createPreviewActivateHandler } from "@/components/proto-canvas/use-preview-click"
import { appToast } from "@/components/shell/app-toast"
import {
  finalizeProto,
  generateDocInChat,
  needDecisionOf,
  needName,
} from "@/lib/mock"
import {
  applyElementProps,
  orphanCount,
  type CanvasViewState,
  type ElementProps,
} from "@/lib/proto"
import { cn } from "@/lib/utils"

type CanvasWorkspaceProps = {
  needId: string
}

export const CanvasWorkspace = ({ needId }: CanvasWorkspaceProps) => {
  const router = useRouter()
  const {
    phase,
    apiMode,
    needApi,
    doc,
    setDoc,
    schedulePatch,
    handleFinalizeApi,
    handleNlPatch,
    handleTreePatch,
    handleUndo,
  } = useCanvasProto(needId)
  const preflight = useCanvasPreflight(needId, apiMode, doc)
  const [view, setView] = useState<CanvasViewState>({
    pageIndex: 0,
    selectedElementId: "el-btn",
    uiState: "default",
    fidelity: "L2",
    rightTab: "prop",
    aiOpen: false,
    canvasMode: "edit",
    previewToast: null,
  })
  const [gapOpen, setGapOpen] = useState(false)
  const [logOpen, setLogOpen] = useState(false)
  const [finalizing, setFinalizing] = useState(false)

  useEffect(() => {
    if (!doc?.elements.length) return
    const exists = doc.elements.some(
      (item) => item.id === view.selectedElementId
    )
    if (!exists) {
      setView((current) => ({
        ...current,
        selectedElementId: doc.elements[0]?.id ?? null,
      }))
    }
  }, [doc, view.selectedElementId])

  const displayName = needApi?.name ?? needName(needId)

  if (phase === "loading") {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#f7f7f8] p-8 text-[13px] text-muted-foreground">
        加载原型画布…
      </div>
    )
  }

  if (phase === "api_missing_proto") {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#f7f7f8] p-8">
        <div className="max-w-md text-center">
          <div className="text-3xl">▤</div>
          <h1 className="mt-3 text-base font-semibold">还没有原型</h1>
          <p className="mt-2 text-[12.8px] leading-relaxed text-muted-foreground">
            回工作区说一句「生成原型」，或点快捷「生成原型」。
          </p>
          <Button asChild className="mt-5">
            <Link href={`/make/${needId}`}>回工作区生成原型</Link>
          </Button>
        </div>
      </div>
    )
  }

  if (phase === "api_proto_load_error" || phase === "need_load_error") {
    const message =
      phase === "need_load_error"
        ? "无法加载需求，请稍后重试。"
        : "原型加载失败，请刷新页面或回到工作区重试。"
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#f7f7f8] p-8">
        <div className="max-w-md text-center">
          <h1 className="text-base font-semibold">加载失败</h1>
          <p className="mt-2 text-[12.8px] leading-relaxed text-muted-foreground">
            {message}
          </p>
          {phase === "api_proto_load_error" ? (
            <Button asChild className="mt-5" variant="outline">
              <Link href={`/make/${needId}`}>回到工作区</Link>
            </Button>
          ) : null}
        </div>
      </div>
    )
  }

  if (!doc) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#f7f7f8] p-8">
        <div className="max-w-md text-center">
          <div className="text-3xl">▤</div>
          <h1 className="mt-3 text-base font-semibold">还没有原型可改</h1>
          <p className="mt-2 text-[12.8px] leading-relaxed text-muted-foreground">
            画布是「改原型」的地方，得先有原型——回会话说一句「生成原型」就行。
          </p>
          <Button asChild className="mt-5">
            <Link href={`/make/${needId}`}>回到会话</Link>
          </Button>
        </div>
      </div>
    )
  }

  const decision = needDecisionOf(needId)
  const orphans = orphanCount(doc)
  const selected =
    doc.elements.find((item) => item.id === view.selectedElementId) ?? null
  const final = doc.status === "final"
  const previewLocked = view.canvasMode === "preview"

  const handlePreviewActivate = createPreviewActivateHandler(doc, setView)

  const patchSelected = (
    patch: ElementProps,
    source: "ai" | "prop",
    summary: string
  ) => {
    if (previewLocked) {
      return
    }
    if (final) {
      appToast.info("已定稿", "属性不可再改")
      return
    }
    if (!selected) {
      appToast.info("先选中元素")
      return
    }
    setDoc((current) => {
      if (!current) return current
      const next = applyElementProps(
        current,
        selected.id,
        patch,
        source,
        summary
      )
      schedulePatch(next)
      return next
    })
    appToast.success(summary)
  }

  const handleFinalize = () => {
    if (finalizing) return
    setFinalizing(true)
    void (async () => {
      try {
        if (apiMode) await handleFinalizeApi()
        else {
          finalizeProto(needId)
          setDoc((current) =>
            current ? { ...current, status: "final" } : current
          )
        }
        appToast.success("已定稿", "可以生成需求文档了")
      } catch (error) {
        if (preflight.handleFinalizeError(error)) return
        appToast.info("定稿失败", "请稍后再试")
      } finally {
        setFinalizing(false)
      }
    })()
  }

  const handleGenDoc = () => {
    generateDocInChat(needId)
    appToast.success("已生成需求文档")
    router.push(`/make/${needId}?tab=doc`)
  }

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[#f7f7f8]">
      <header className="flex flex-wrap items-center gap-2 border-b border-border bg-background px-4 py-2.5">
        <Button asChild variant="outline" size="sm" className="h-7">
          <Link href={`/make/${needId}`}>← 返回会话</Link>
        </Button>
        <div className="text-[12.8px] font-medium">
          {displayName} · {doc.pages[view.pageIndex]?.name}
        </div>
        <span
          className={cn(
            "rounded px-1.5 text-[10.5px] font-medium",
            final
              ? "bg-success/10 text-success"
              : "bg-warning/10 text-warning"
          )}
        >
          {final ? "定稿" : "探索稿"}
        </span>
        <div className="flex rounded-lg bg-muted p-0.5">
          {(
            [
              ["L1", "线框"],
              ["L2", "高保真"],
              ["L3", "可交互"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              className={cn(
                "h-7 rounded-md px-2.5 text-[12px]",
                view.fidelity === key
                  ? "bg-background font-medium shadow-sm"
                  : "text-muted-foreground"
              )}
              onClick={() => {
                if (key === "L3") {
                  appToast.info("可交互", "L3 属 P0.5，P0 仅展示入口")
                  return
                }
                setView((current) => ({ ...current, fidelity: key }))
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <CanvasModeToolbar
          canvasMode={view.canvasMode}
          onEdit={() =>
            setView((current) => ({ ...current, canvasMode: "edit" }))
          }
          onPreview={() =>
            setView((current) => ({
              ...current,
              canvasMode: "preview",
              selectedElementId: null,
              aiOpen: false,
            }))
          }
          onReset={() =>
            setView((current) => ({
              ...current,
              pageIndex: 0,
              uiState: "default",
              previewToast: null,
            }))
          }
        />
        <div className="ml-auto flex gap-2">
          {apiMode && !final ? (
            <Button
              size="sm"
              variant="outline"
              className="h-7"
              disabled={!doc.previousSnapshot || previewLocked}
              onClick={() => void handleUndo()}
            >
              撤销
            </Button>
          ) : null}
          {final ? (
            <Button size="sm" className="h-7" onClick={handleGenDoc}>
              生成需求文档
            </Button>
          ) : (
            <Button
              size="sm"
              className="h-7"
              disabled={finalizing || !preflight.canFinalize}
              onClick={handleFinalize}
            >
              定稿
            </Button>
          )}
        </div>
      </header>

      <div className="flex items-center gap-2 border-b border-[#efe2c2] bg-[#fffdf5] px-4 py-2 text-[12px] text-[#8a6415]">
        <span>
          ⓘ {orphans} 个元素文档尚未描述 · 1 个状态待决策（账号锁定）
        </span>
        <button
          type="button"
          className="underline"
          onClick={() => setGapOpen(true)}
        >
          查看
        </button>
        <Link
          href={`/make/${needId}?tab=decision`}
          className="underline"
        >
          本次依据 {decision?.decided.length ?? 0} 条 · 待确认{" "}
          {(decision?.pending.length ?? 0) + 1} 处
        </Link>
        <span className="ml-auto">
          {final ? null : "探索稿：不可打包交付、不进评审链接"}
        </span>
      </div>

      {preflight.active ? <PreflightPanel {...preflight.panelProps} /> : null}

      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[176px_minmax(0,1fr)_286px]">
        <aside className="overflow-auto border-r border-border bg-[#fcfcfc] p-3">
          <h2 className="mb-1.5 px-1.5 text-[10.5px] font-semibold tracking-wide text-muted-foreground">
            页面
          </h2>
          {doc.pages.map((page, index) => (
            <button
              key={page.id}
              type="button"
              className={cn(
                "mb-0.5 flex w-full items-center rounded-lg px-2.5 py-1.5 text-left text-[12.3px]",
                view.pageIndex === index
                  ? "bg-secondary font-medium text-foreground"
                  : "text-muted-foreground hover:bg-muted"
              )}
              onClick={() =>
                setView((current) => ({ ...current, pageIndex: index }))
              }
            >
              ▸ {page.name}
            </button>
          ))}
          <h2 className="mb-1.5 mt-4 px-1.5 text-[10.5px] font-semibold tracking-wide text-muted-foreground">
            元素清单
          </h2>
          {doc.elements
            .filter((element) => {
              const page = doc.pages[view.pageIndex]
              return page ? element.pageId === page.id : true
            })
            .map((element) => {
              const orphan = !element.docClauseId
              return (
                <button
                  key={element.id}
                  type="button"
                  className={cn(
                    "mb-0.5 flex w-full items-center gap-1 rounded-md px-2.5 py-1 text-left text-[12px]",
                    view.selectedElementId === element.id
                      ? "bg-secondary font-medium"
                      : "hover:bg-muted",
                    orphan ? "text-destructive" : "text-muted-foreground"
                  )}
                  onClick={() => {
                    const pageIdx = doc.pages.findIndex(
                      (page) => page.id === element.pageId
                    )
                    setView((current) => ({
                      ...current,
                      selectedElementId: element.id,
                      pageIndex: pageIdx >= 0 ? pageIdx : current.pageIndex,
                    }))
                  }}
                >
                  <span aria-hidden>{orphan ? "●" : "○"}</span>
                  {element.name}
                </button>
              )
            })}
          <h2 className="mb-1.5 mt-4 px-1.5 text-[10.5px] font-semibold tracking-wide text-muted-foreground">
            变更
          </h2>
          <button
            type="button"
            className="w-full rounded-md px-2.5 py-1.5 text-left text-[12px] text-muted-foreground hover:bg-muted"
            onClick={() => setLogOpen(true)}
          >
            查看变更记录（{doc.changes.length}）
          </button>
        </aside>

        <section className="relative overflow-auto p-6">
          <div className="flex flex-col items-center">
            <PhoneStage
              doc={doc}
              pageIndex={view.pageIndex}
              uiState={view.uiState}
              lofi={view.fidelity === "L1"}
              selectedElementId={view.selectedElementId}
              canvasMode={view.canvasMode}
              onSelect={(elementId) =>
                setView((current) => ({
                  ...current,
                  selectedElementId: elementId,
                  aiOpen: true,
                }))
              }
              onPreviewActivate={handlePreviewActivate}
            />
            <PreviewToast message={view.previewToast} />
            <CanvasUiStateToolbar
              uiState={view.uiState}
              previewLocked={previewLocked}
              onUiStateChange={(uiState) =>
                setView((current) => ({ ...current, uiState }))
              }
            />
          </div>
          <CanvasAiDock
            open={view.aiOpen && !previewLocked}
            element={selected}
            final={final}
            apiMode={apiMode}
            pageId={doc.pages[view.pageIndex]?.id ?? null}
            pageHasTree={Boolean(doc.pages[view.pageIndex]?.tree)}
            onOpen={() => {
              if (previewLocked) return
              setView((current) => ({ ...current, aiOpen: true }))
            }}
            onClose={() =>
              setView((current) => ({ ...current, aiOpen: false }))
            }
            onNlPatch={async (message, focusElementId, pageId) => {
              if (previewLocked) return false
              return handleNlPatch(message, focusElementId, pageId)
            }}
            onTreePatch={async (message, focus) => {
              if (previewLocked) return false
              return handleTreePatch(message, focus)
            }}
            onMockAiPatch={(patch, summary) =>
              patchSelected(patch, "ai", summary)
            }
          />
        </section>

        <fieldset
          disabled={previewLocked}
          className={cn(
            "min-h-0 border-0 p-0",
            previewLocked && "pointer-events-none opacity-60"
          )}
        >
          <CanvasRightPanel
            needId={needId}
            doc={doc}
            tab={view.rightTab}
            selected={selected}
            decision={decision}
            onTabChange={(rightTab) =>
              setView((current) => ({ ...current, rightTab }))
            }
            onPatch={(patch, source, summary) =>
              patchSelected(patch, source, summary)
            }
          />
        </fieldset>
      </div>

      <CanvasWorkspaceSheets
        doc={doc}
        gapOpen={gapOpen}
        onGapOpenChange={setGapOpen}
        logOpen={logOpen}
        onLogOpenChange={setLogOpen}
      />
    </div>
  )
}
