"use client"

import { ElementView } from "@/components/proto-canvas/element-view"
import {
  D2_TYPES,
  UiNodeView,
} from "@/components/proto-canvas/ui-node-view"
import type {
  CanvasMode,
  FrameNode,
  FrameNodeType,
  ProtoDocument,
} from "@/lib/proto"
import { layoutToClassAndStyle } from "@/lib/proto/frame-layout"
import { cn } from "@/lib/utils"

type FrameTreeStageProps = {
  doc: ProtoDocument
  tree: FrameNode
  selectedElementId: string | null
  emphasizeError: boolean
  canvasMode?: CanvasMode
  onSelect: (elementId: string) => void
  onPreviewActivate?: (elementId: string) => void
}

const LAYOUT_TYPES = new Set<FrameNodeType>([
  "stack",
  "header",
  "sidebar",
  "main",
  "section",
  "footer",
])

export const FrameTreeStage = ({
  doc,
  tree,
  selectedElementId,
  emphasizeError,
  canvasMode = "edit",
  onSelect,
  onPreviewActivate,
}: FrameTreeStageProps) => {
  const byId = new Map(doc.elements.map((el) => [el.id, el]))

  return (
    <div className="relative h-full min-h-0 w-full">
      <FrameNodeView
        node={tree}
        byId={byId}
        selectedElementId={selectedElementId}
        emphasizeError={emphasizeError}
        canvasMode={canvasMode}
        onSelect={onSelect}
        onPreviewActivate={onPreviewActivate}
      />
    </div>
  )
}

type NodeViewProps = {
  node: FrameNode
  byId: Map<string, ProtoDocument["elements"][number]>
  selectedElementId: string | null
  emphasizeError: boolean
  canvasMode: CanvasMode
  onSelect: (elementId: string) => void
  onPreviewActivate?: (elementId: string) => void
}

const FrameNodeView = ({
  node,
  byId,
  selectedElementId,
  emphasizeError,
  canvasMode,
  onSelect,
  onPreviewActivate,
}: NodeViewProps) => {
  if (D2_TYPES.has(node.type)) {
    return (
      <UiNodeView
        node={node}
        byId={byId}
        selectedElementId={selectedElementId}
        emphasizeError={emphasizeError}
        canvasMode={canvasMode}
        onSelect={onSelect}
        onPreviewActivate={onPreviewActivate}
        renderChild={(child) => (
          <FrameNodeView
            node={child}
            byId={byId}
            selectedElementId={selectedElementId}
            emphasizeError={emphasizeError}
            canvasMode={canvasMode}
            onSelect={onSelect}
            onPreviewActivate={onPreviewActivate}
          />
        )}
      />
    )
  }

  const children = node.children ?? []
  const isLayout = LAYOUT_TYPES.has(node.type) && children.length > 0

  if (!isLayout) {
    return (
      <LeafView
        node={node}
        byId={byId}
        selectedElementId={selectedElementId}
        emphasizeError={emphasizeError}
        canvasMode={canvasMode}
        onSelect={onSelect}
        onPreviewActivate={onPreviewActivate}
      />
    )
  }

  const direction = node.layout?.direction
  const rowLayout =
    direction === "row"
      ? true
      : direction === "column"
        ? false
        : node.type === "stack" &&
          children.some(
            (child) => child.type === "sidebar" || child.type === "main"
          )

  const laid = layoutToClassAndStyle(node.layout)

  return (
    <div
      className={cn(regionClass(node.type, rowLayout), laid.className)}
      style={laid.style}
      data-frame-type={node.type}
    >
      {children.map((child) => (
        <FrameNodeView
          key={child.id}
          node={child}
          byId={byId}
          selectedElementId={selectedElementId}
          emphasizeError={emphasizeError}
          canvasMode={canvasMode}
          onSelect={onSelect}
          onPreviewActivate={onPreviewActivate}
        />
      ))}
    </div>
  )
}

const LeafView = ({
  node,
  byId,
  selectedElementId,
  emphasizeError,
  canvasMode,
  onSelect,
  onPreviewActivate,
}: NodeViewProps) => {
  if (node.type === "spacer") {
    return <div className="h-3 shrink-0" aria-hidden data-frame-type="spacer" />
  }

  const bindId = node.bindElementId
  if (bindId) {
    const element = byId.get(bindId)
    if (element) {
      return (
        <div className="px-1 py-0.5" data-frame-type={node.type}>
          <ElementView
            element={element}
            selected={selectedElementId === element.id}
            emphasizeError={emphasizeError}
            canvasMode={canvasMode}
            onSelect={onSelect}
            onPreviewActivate={onPreviewActivate}
          />
        </div>
      )
    }
  }

  return (
    <div
      className="mx-1 my-0.5 rounded-md bg-muted/60 px-3 py-2 text-[11px] text-muted-foreground"
      data-frame-type={node.type}
    >
      {node.type}
    </div>
  )
}

const regionClass = (type: FrameNodeType, rowLayout: boolean): string => {
  switch (type) {
    case "header":
      return "flex flex-col gap-2 border-b border-[#eceeef] bg-[#f7f8f9] px-4 py-3"
    case "sidebar":
      return "flex w-[180px] shrink-0 flex-col gap-2 border-r border-[#eceeef] bg-[#f3f4f6] px-3 py-4"
    case "main":
      return "flex min-w-0 flex-1 flex-col gap-3 bg-white px-4 py-4"
    case "section":
      return "mx-3 my-2 flex flex-col gap-2 rounded-md bg-[#fafbfc] px-3 py-3"
    case "footer":
      return "flex flex-col gap-2 border-t border-[#eceeef] bg-[#fafbfc] px-4 py-3"
    case "stack":
      return cn(
        "flex min-h-0 w-full",
        rowLayout ? "flex-row items-stretch" : "flex-col"
      )
    default:
      return "flex flex-col gap-2"
  }
}
