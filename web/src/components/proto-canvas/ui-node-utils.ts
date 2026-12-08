import type { CSSProperties } from "react"
import type { FrameNode } from "@/lib/proto"

export const asString = (value: unknown, fallback = ""): string =>
  typeof value === "string" ? value : fallback

export const asBool = (value: unknown, fallback = false): boolean =>
  typeof value === "boolean" ? value : fallback

export const styleFromNode = (node: FrameNode): CSSProperties => {
  const style: CSSProperties = {}
  const raw = node.style ?? {}
  if (typeof raw.background === "string") style.background = raw.background
  if (typeof raw.borderRadius === "string" || typeof raw.borderRadius === "number") {
    style.borderRadius = raw.borderRadius
  }
  if (typeof raw.borderBottom === "string") style.borderBottom = raw.borderBottom
  if (typeof raw.borderTop === "string") style.borderTop = raw.borderTop
  if (typeof raw.borderColor === "string") style.borderColor = raw.borderColor
  if (typeof raw.color === "string") style.color = raw.color
  if (typeof raw.opacity === "string" || typeof raw.opacity === "number") {
    style.opacity = raw.opacity as CSSProperties["opacity"]
  }
  if (typeof raw.height === "string" || typeof raw.height === "number") {
    style.height = raw.height
  }
  if (typeof raw.width === "string" || typeof raw.width === "number") {
    style.width = raw.width
  }
  if (typeof raw.fontSize === "string" || typeof raw.fontSize === "number") {
    style.fontSize = raw.fontSize
  }
  if (typeof raw.fontWeight === "string" || typeof raw.fontWeight === "number") {
    style.fontWeight = raw.fontWeight
  }
  return style
}

export const selectedRing = (selected: boolean): string =>
  selected ? "ring-2 ring-foreground/40 ring-offset-1" : ""

export const textVariantClass = (variant: string): string => {
  switch (variant) {
    case "navTitle":
      return "text-[15px] font-semibold text-foreground"
    case "titleMd":
      return "text-[15px] font-semibold text-foreground"
    case "caption":
      return "text-[11px] text-muted-foreground"
    case "body":
    default:
      return "text-[12.5px] leading-snug text-foreground"
  }
}