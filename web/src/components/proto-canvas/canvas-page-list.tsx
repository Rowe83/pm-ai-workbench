"use client"

import type { CanvasViewState } from "@/lib/proto"
import type { ProtoDocument } from "@/lib/proto/types"
import { cn } from "@/lib/utils"

type CanvasPageListProps = {
  doc: ProtoDocument
  view: CanvasViewState
  onSelectPage: (index: number) => void
  onSelectElement: (elementId: string, pageIndex: number) => void
  onOpenChangeLog: () => void
}

export const CanvasPageList = ({
  doc,
  view,
  onSelectPage,
  onSelectElement,
  onOpenChangeLog,
}: CanvasPageListProps) => (
  <aside className="overflow-auto border-r border-border bg-[#fcfcfc] p-3">
    <h2 className="mb-1.5 px-1.5 text-[10.5px] font-semibold tracking-wide text-muted-foreground">
      页面
    </h2>
    {doc.pages.map((page, index) => (
      <button
        key={page.id}
        type="button"
        className={cn(
          "mb-0.5 flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[12.3px]",
          view.pageIndex === index
            ? "bg-secondary font-medium text-foreground"
            : "text-muted-foreground hover:bg-muted"
        )}
        onClick={() => onSelectPage(index)}
      >
        {page.preview_image_data_url ? (
          <img
            src={page.preview_image_data_url}
            alt=""
            className="h-8 w-12 shrink-0 rounded border border-border object-cover"
          />
        ) : (
          <span className="inline-block h-8 w-12 shrink-0 rounded border border-dashed border-border bg-muted" />
        )}
        <span className="truncate">▸ {page.name}</span>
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
              onSelectElement(element.id, pageIdx >= 0 ? pageIdx : view.pageIndex)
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
      onClick={onOpenChangeLog}
    >
      查看变更记录（{doc.changes.length}）
    </button>
  </aside>
)