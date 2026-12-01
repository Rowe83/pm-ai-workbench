"use client"

import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { mockDb } from "@/lib/mock"
import type { ProtoDocument } from "@/lib/proto"

type CanvasWorkspaceSheetsProps = {
  doc: ProtoDocument
  gapOpen: boolean
  onGapOpenChange: (open: boolean) => void
  logOpen: boolean
  onLogOpenChange: (open: boolean) => void
}

export const CanvasWorkspaceSheets = ({
  doc,
  gapOpen,
  onGapOpenChange,
  logOpen,
  onLogOpenChange,
}: CanvasWorkspaceSheetsProps) => (
  <>
    <Sheet open={gapOpen} onOpenChange={onGapOpenChange}>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>文档缺口</SheetTitle>
        </SheetHeader>
        <ul className="mt-4 space-y-2 text-[12.5px]">
          {doc.elements
            .filter((item) => !item.docClauseId)
            .map((item) => (
              <li key={item.id} className="rounded-md bg-muted px-3 py-2">
                <b>{item.name}</b>
                <div className="text-muted-foreground">
                  {item.note ?? "文档未描述"}
                </div>
              </li>
            ))}
          {mockDb.doc.gaps.map((gap) => (
            <li key={gap.text} className="rounded-md bg-warning/10 px-3 py-2">
              {gap.text}
              <div className="text-[11.5px] text-muted-foreground">
                {gap.from}
              </div>
            </li>
          ))}
        </ul>
      </SheetContent>
    </Sheet>

    <Sheet open={logOpen} onOpenChange={onLogOpenChange}>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>变更记录</SheetTitle>
        </SheetHeader>
        <ul className="mt-4 space-y-2 text-[12.5px]">
          {doc.changes.map((change) => (
            <li
              key={change.id}
              className="rounded-md border border-border px-3 py-2"
            >
              <div className="font-medium">{change.text}</div>
              <div className="text-[11.5px] text-muted-foreground">
                {change.kind} · {change.scope} · {change.at} · {change.by}
              </div>
            </li>
          ))}
        </ul>
      </SheetContent>
    </Sheet>
  </>
)