"use client"

import type { CSSProperties, ReactNode } from "react"
import type { CanvasMode, FrameNode, FrameNodeType, ProtoDocument } from "@/lib/proto"
import { layoutToClassAndStyle } from "@/lib/proto/frame-layout"
import { cn } from "@/lib/utils"
import {
  asBool,
  asString,
  selectedRing,
  styleFromNode,
} from "@/components/proto-canvas/ui-node-utils"

export type Phase2NodeViewProps = {
  node: FrameNode
  byId: Map<string, ProtoDocument["elements"][number]>
  selectedElementId: string | null
  emphasizeError: boolean
  canvasMode: CanvasMode
  onSelect: (elementId: string) => void
  onPreviewActivate?: (elementId: string) => void
  renderChild: (node: FrameNode) => ReactNode
}

const PHASE2_TYPES = new Set<FrameNodeType>([
  "Grid",
  "KeyValueItem",
  "AgreementRow",
  "CheckboxRow",
  "Badge",
  "AlertBox",
])

export const BADGE_TONE_CLASS: Record<string, string> = {
  default: "bg-[#F5F7FA] text-muted-foreground",
  warning: "bg-[#FFF4E5] text-[#B45309]",
  success: "bg-[#E8F8EF] text-[#167C46]",
  primary: "bg-[#EEF2FF] text-[#3B5BDB]",
  danger: "bg-[#FEECEC] text-[#C92A2A]",
}

const STATUS_TONE_TEXT_CLASS: Record<string, string> = {
  default: "text-muted-foreground",
  warning: "text-[#B45309]",
  success: "text-[#167C46]",
  primary: "text-[#3B5BDB]",
  danger: "text-[#C92A2A]",
}

const HIGHLIGHT_VALUE_CLASS: Record<string, string> = {
  default: "text-foreground",
  success: "text-[#167C46]",
  warning: "text-[#B45309]",
  danger: "text-[#C92A2A]",
}

const ALERT_TONE_CLASS: Record<string, string> = {
  default: "border-[#EBEDF0] bg-[#F5F7FA] text-foreground",
  warning: "border-[#F3E2B3] bg-[#FFFBEB] text-[#8A6415]",
  danger: "border-[#F5C2C2] bg-[#FEECEC] text-[#C92A2A]",
  info: "border-[#B8D4FE] bg-[#EEF2FF] text-[#1C4ED8]",
}

const AlertGlyph = ({ icon }: { icon: string }) => {
  const normalized = icon.trim().toLowerCase()
  if (normalized === "info" || normalized === "i") {
    return (
      <span aria-hidden className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-current/10 text-[11px] font-bold">
        i
      </span>
    )
  }
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      className="h-5 w-5 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M12 9v4" />
      <path d="M12 17h.01" />
      <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
    </svg>
  )
}

const gridColumns = (layout?: FrameNode["layout"]): number => {
  const raw = layout?.columns
  if (typeof raw === "number" && Number.isFinite(raw)) {
    const rounded = Math.round(raw)
    if (rounded >= 2 && rounded <= 4) return rounded
  }
  return 2
}

export const renderPhase2Node = ({
  node,
  selectedElementId,
  canvasMode,
  onSelect,
  onPreviewActivate,
  renderChild,
}: Phase2NodeViewProps): ReactNode | null => {
  if (!PHASE2_TYPES.has(node.type)) {
    return null
  }

  const props = node.props ?? {}
  const selectId = node.bindElementId ?? node.id
  const selected = selectedElementId === selectId
  const laid = layoutToClassAndStyle(node.layout)
  const nodeStyle = { ...styleFromNode(node), ...laid.style }

  const handleActivate = (event?: { stopPropagation: () => void }) => {
    event?.stopPropagation()
    if (canvasMode === "preview") {
      onPreviewActivate?.(selectId)
      return
    }
    onSelect(selectId)
  }

  switch (node.type) {
    case "Grid": {
      const children = node.children ?? []
      const columns = gridColumns(node.layout)
      const layout = node.layout
      const gridStyle: CSSProperties = {
        display: "grid",
        gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
        ...nodeStyle,
      }
      if (layout?.gap !== undefined) {
        gridStyle.gap =
          typeof layout.gap === "number" ? `${layout.gap}px` : layout.gap
      }
      if (layout?.padding !== undefined) gridStyle.padding = layout.padding
      if (layout?.margin !== undefined) gridStyle.margin = layout.margin
      if (layout?.marginTop !== undefined) gridStyle.marginTop = layout.marginTop

      return (
        <div
          className="w-full"
          style={gridStyle}
          data-frame-type={node.type}
        >
          {children.map((child) => (
            <div key={child.id} className="min-w-0">
              {renderChild(child)}
            </div>
          ))}
        </div>
      )
    }

    case "KeyValueItem": {
      const label = asString(props.label, "标签")
      const value = asString(props.value, "—")
      const highlight = asString(props.highlight, "default")
      return (
        <button
          type="button"
          onClick={handleActivate}
          className={cn(
            "flex w-full min-w-0 flex-col rounded-md px-1 py-1 text-left",
            selectedRing(selected)
          )}
          style={nodeStyle}
          data-frame-type={node.type}
          aria-pressed={selected}
          aria-label={`${label} ${value}`}
        >
          <span className="text-[11px] text-muted-foreground">{label}</span>
          <span
            className={cn(
              "mt-0.5 text-[12.5px] font-medium leading-snug",
              HIGHLIGHT_VALUE_CLASS[highlight] ?? HIGHLIGHT_VALUE_CLASS.default
            )}
          >
            {value}
          </span>
        </button>
      )
    }

    case "AgreementRow": {
      const title = asString(props.title, "协议")
      const tag = asString(props.tag)
      const statusText = asString(props.statusText)
      const statusTone = asString(props.statusTone, "default")
      return (
        <button
          type="button"
          onClick={handleActivate}
          className={cn(
            "flex w-full items-center justify-between gap-2 rounded-lg bg-[#F7F8FA] px-3 py-2.5 text-left",
            laid.className,
            selectedRing(selected)
          )}
          style={nodeStyle}
          data-frame-type={node.type}
          aria-pressed={selected}
          aria-label={title}
        >
          <span className="flex min-w-0 flex-1 items-center gap-2">
            <span className="truncate text-[12.5px] font-medium text-foreground">
              {title}
            </span>
            {tag ? (
              <span
                className={cn(
                  "shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium",
                  BADGE_TONE_CLASS.warning
                )}
              >
                {tag}
              </span>
            ) : null}
          </span>
          {statusText ? (
            <span
              className={cn(
                "shrink-0 text-[11px] font-medium",
                STATUS_TONE_TEXT_CLASS[statusTone] ??
                  STATUS_TONE_TEXT_CLASS.default
              )}
            >
              {statusText}
            </span>
          ) : null}
        </button>
      )
    }

    case "CheckboxRow": {
      const checked = asBool(props.checked)
      const text = asString(props.text, "确认项")
      return (
        <button
          type="button"
          onClick={handleActivate}
          className={cn(
            "flex w-full items-start gap-2 rounded-md px-0.5 py-1 text-left",
            selectedRing(selected)
          )}
          style={nodeStyle}
          data-frame-type={node.type}
          aria-pressed={selected}
          aria-label={text}
        >
          <span aria-hidden className="mt-px text-[14px] leading-none text-foreground">
            {checked ? "☑" : "□"}
          </span>
          <span className="min-w-0 flex-1 text-[12px] leading-snug text-foreground">
            {text}
          </span>
        </button>
      )
    }

    case "Badge": {
      const text = asString(props.text, "标签")
      const tone = asString(props.tone, "default")
      return (
        <button
          type="button"
          onClick={handleActivate}
          className={cn(
            "inline-flex rounded px-1.5 py-0.5 text-[10.5px] font-medium",
            BADGE_TONE_CLASS[tone] ?? BADGE_TONE_CLASS.default,
            selectedRing(selected)
          )}
          style={nodeStyle}
          data-frame-type={node.type}
          aria-pressed={selected}
          aria-label={text}
        >
          {text}
        </button>
      )
    }

    case "AlertBox": {
      const title = asString(props.title)
      const text = asString(props.text, asString(props.body, "提示"))
      const tone = asString(props.tone, "warning")
      const icon = asString(props.icon, "tip")
      const toneClass = ALERT_TONE_CLASS[tone] ?? ALERT_TONE_CLASS.warning
      return (
        <button
          type="button"
          onClick={handleActivate}
          className={cn(
            "mx-4 flex w-[calc(100%-2rem)] gap-2.5 rounded-lg border px-3 py-2.5 text-left",
            toneClass,
            selectedRing(selected)
          )}
          style={nodeStyle}
          data-frame-type={node.type}
          aria-pressed={selected}
          aria-label={title || text}
        >
          <AlertGlyph icon={icon} />
          <span className="min-w-0 flex-1">
            {title ? (
              <span className="block text-[12.5px] font-semibold">{title}</span>
            ) : null}
            <span className="block text-[12px] leading-snug">{text}</span>
          </span>
        </button>
      )
    }

    default:
      return null
  }
}