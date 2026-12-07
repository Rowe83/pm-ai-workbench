"use client"

import { ElementView } from "@/components/proto-canvas/element-view"
import { FrameTreeStage } from "@/components/proto-canvas/frame-tree-stage"
import type {
  CanvasMode,
  ProtoDocument,
  ProtoElement,
  UiState,
} from "@/lib/proto"
import { cn } from "@/lib/utils"

type PhoneStageProps = {
  doc: ProtoDocument
  pageIndex: number
  uiState: UiState
  lofi: boolean
  selectedElementId: string | null
  canvasMode?: CanvasMode
  onSelect: (elementId: string) => void
  onPreviewActivate?: (elementId: string) => void
}

const emptyCopy = ["尚未获得手机号，无法继续", "验证码已过期", "暂无内容"]
const loadingCopy = ["正在登录…", "正在校验验证码…", "加载中…"]

export const PhoneStage = ({
  doc,
  pageIndex,
  uiState,
  lofi,
  selectedElementId,
  canvasMode = "edit",
  onSelect,
  onPreviewActivate,
}: PhoneStageProps) => {
  const page = doc.pages[pageIndex]
  const hasTree = page?.tree != null
  const vw = doc.viewport.w
  const vh = doc.viewport.h
  const isAdmin = doc.layoutIntent === "admin" || vw >= 800
  const pageElements = page
    ? doc.elements.filter((item) => item.pageId === page.id)
    : []

  return (
    <div className="flex flex-col items-center" style={{ width: vw }}>
      <div className="mb-2 flex w-full justify-between text-[11px] text-muted-foreground">
        <span>
          {page?.name ?? "页面"} · {vw}×{vh} · {lofi ? "线框" : "高保真"}
          {doc.layoutIntent ? ` · ${doc.layoutIntent}` : ""}
        </span>
        <span>
          四态：
          {{ default: "默认", empty: "空", error: "错", loading: "载" }[uiState]}
        </span>
      </div>
      <div
        className={cn(
          "flex flex-col overflow-hidden border border-[#eceeef] bg-white shadow-[0_10px_34px_rgba(20,26,32,0.11)]",
          isAdmin ? "rounded-md" : "rounded-[13px]",
          lofi && "grayscale contrast-[0.96]"
        )}
        style={{ width: vw, height: vh }}
      >
        {!isAdmin ? (
          <div className="flex h-6 shrink-0 items-center justify-between border-b border-[#f3f4f5] bg-[#fcfcfd] px-3 text-[9.5px] text-[#a3a9ad]">
            <span>9:41</span>
            <span>●●● ⌁</span>
          </div>
        ) : null}
        <div
          className={cn(
            "min-h-0 flex-1",
            hasTree ? "overflow-hidden" : "overflow-y-auto overscroll-contain"
          )}
        >
          {uiState === "empty" || uiState === "loading" ? (
            <div className="grid h-full place-items-center px-6 text-center">
              {uiState === "loading" ? (
                <div>
                  <div className="mx-auto h-5 w-5 animate-spin rounded-full border-2 border-muted-foreground/30 border-t-foreground" />
                  <div className="mt-2.5 text-[11.5px] text-muted-foreground">
                    {loadingCopy[pageIndex] ?? "加载中…"}
                  </div>
                </div>
              ) : (
                <div>
                  <div className="text-[30px]">∅</div>
                  <div className="mt-2 text-[12px] text-muted-foreground">
                    {emptyCopy[pageIndex] ?? "暂无内容"}
                  </div>
                  <div className="mt-1 text-[10.5px] text-[#b6babe]">
                    空态需要给出下一步动作
                  </div>
                </div>
              )}
            </div>
          ) : hasTree && page?.tree ? (
            <FrameTreeStage
              doc={doc}
              tree={page.tree}
              selectedElementId={selectedElementId}
              emphasizeError={uiState === "error"}
              canvasMode={canvasMode}
              onSelect={onSelect}
              onPreviewActivate={onPreviewActivate}
            />
          ) : (
            <PageElements
              elements={pageElements}
              selectedElementId={selectedElementId}
              emphasizeError={uiState === "error"}
              canvasMode={canvasMode}
              onSelect={onSelect}
              onPreviewActivate={onPreviewActivate}
            />
          )}
        </div>
      </div>
    </div>
  )
}

const PageElements = ({
  elements,
  selectedElementId,
  emphasizeError,
  canvasMode,
  onSelect,
  onPreviewActivate,
}: {
  elements: ProtoElement[]
  selectedElementId: string | null
  emphasizeError: boolean
  canvasMode: CanvasMode
  onSelect: (elementId: string) => void
  onPreviewActivate?: (elementId: string) => void
}) => {
  if (elements.length === 0) {
    return (
      <div className="grid min-h-[300px] place-items-center px-6 text-center text-[12px] text-muted-foreground">
        本页暂无元素
      </div>
    )
  }

  return (
    <div className="flex min-h-[300px] flex-col gap-3 px-5 py-6">
      {elements.map((element) => (
        <ElementView
          key={element.id}
          element={element}
          selected={selectedElementId === element.id}
          emphasizeError={emphasizeError}
          canvasMode={canvasMode}
          onSelect={onSelect}
          onPreviewActivate={onPreviewActivate}
        />
      ))}
    </div>
  )
}
