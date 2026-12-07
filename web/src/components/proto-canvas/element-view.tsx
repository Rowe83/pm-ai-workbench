"use client"

import type { ReactNode } from "react"

import type { ProtoElement } from "@/lib/proto"
import { cn } from "@/lib/utils"

type ElementViewProps = {
  element: ProtoElement
  selected: boolean
  emphasizeError: boolean
  canvasMode?: "edit" | "preview"
  onSelect: (elementId: string) => void
  onPreviewActivate?: (elementId: string) => void
}

export const ElementView = ({
  element,
  selected,
  emphasizeError,
  canvasMode = "edit",
  onSelect,
  onPreviewActivate,
}: ElementViewProps) => {
  const orphan = !element.docClauseId
  const text = element.props.text ?? element.name
  const radius = element.props.radius ?? 9
  const color = element.props.color
  const background = element.props.background
  const borderColor = element.props.borderColor
  const fontSize = element.props.fontsize
  const fontWeight = element.props.fontWeight
  const height = element.props.height
  const disabled = element.props.disabled === true
  const borderStyle = borderColor
    ? {
        borderColor,
        borderWidth: 1,
        borderStyle: "solid" as const,
      }
    : {}

  let body: ReactNode
  switch (element.role) {
    case "title":
      body = (
        <h1
          className="text-[18px] font-semibold text-foreground"
          style={{
            fontSize: fontSize ?? 18,
            fontWeight: fontWeight ?? undefined,
            color: color ?? undefined,
            ...borderStyle,
          }}
        >
          {text}
        </h1>
      )
      break
    case "input":
      body = (
        <div>
          <div className="mb-1 text-[11.5px] text-muted-foreground">
            {element.name}
          </div>
          <div
            className="bg-[#f6f6f7] px-3 py-2.5 text-[12.5px] text-muted-foreground"
            style={{ borderRadius: radius, ...borderStyle }}
          >
            {text}
          </div>
        </div>
      )
      break
    case "button":
      body = (
        <div
          className="grid place-items-center text-[13px] font-medium text-white"
          style={{
            background: background ?? "#5b5bea",
            color: color ?? "#ffffff",
            borderRadius: radius,
            opacity: disabled ? 0.45 : 1,
            height: height ?? 40,
            ...borderStyle,
          }}
        >
          {text}
        </div>
      )
      break
    case "tip":
      body = (
        <p
          className="text-[12px]"
          style={{
            color:
              color ?? (emphasizeError ? "#e05252" : "#6b7280"),
            fontSize: fontSize ?? 12,
            fontWeight: fontWeight ?? undefined,
            ...borderStyle,
          }}
        >
          {text}
        </p>
      )
      break
    case "link":
      body = (
        <p
          className="text-center text-[11px] text-muted-foreground"
          style={{
            color: color ?? undefined,
            fontSize: fontSize ?? 11,
            fontWeight: fontWeight ?? undefined,
            ...borderStyle,
          }}
        >
          {text}
        </p>
      )
      break
    case "text":
      body = (
        <p
          className="text-[12px] text-muted-foreground"
          style={{
            color: color ?? undefined,
            fontSize: fontSize ?? 12,
            fontWeight: fontWeight ?? undefined,
            ...borderStyle,
          }}
        >
          {text}
        </p>
      )
      break
    default:
      body = (
        <div
          className={cn(
            "rounded-md px-3 py-2 text-[12.5px] text-foreground",
            borderColor
              ? "border"
              : "border border-dashed border-border/80"
          )}
          style={{
            color: color ?? undefined,
            background: background ?? undefined,
            borderRadius: radius,
            fontSize: fontSize ?? 12.5,
            fontWeight: fontWeight ?? undefined,
            ...borderStyle,
          }}
        >
          <div className="mb-0.5 text-[10.5px] text-muted-foreground">
            {element.name}
          </div>
          {text}
        </div>
      )
  }

  return (
    <Target
      element={element}
      selected={selected}
      orphan={orphan}
      canvasMode={canvasMode}
      onSelect={onSelect}
      onPreviewActivate={onPreviewActivate}
    >
      {body}
    </Target>
  )
}

const Target = ({
  element,
  selected,
  orphan,
  canvasMode,
  onSelect,
  onPreviewActivate,
  className,
  children,
}: {
  element: ProtoElement
  selected: boolean
  orphan?: boolean
  canvasMode: "edit" | "preview"
  onSelect: (id: string) => void
  onPreviewActivate?: (id: string) => void
  className?: string
  children: ReactNode
}) => (
  <button
    type="button"
    onClick={() => {
      if (canvasMode === "preview") {
        onPreviewActivate?.(element.id)
        return
      }
      onSelect(element.id)
    }}
    className={cn(
      "w-full rounded-md text-left transition-shadow",
      selected && "ring-2 ring-foreground/40",
      orphan && "outline outline-1 outline-offset-2 outline-destructive/50",
      className
    )}
    aria-pressed={selected}
    aria-label={element.name}
  >
    {children}
  </button>
)
