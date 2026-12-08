import type { CSSProperties } from "react"
import type { FrameLayout } from "./types"

const JUSTIFY_CLASS: Record<NonNullable<FrameLayout["justify"]>, string> = {
  start: "justify-start",
  center: "justify-center",
  end: "justify-end",
  between: "justify-between",
  around: "justify-around",
}

const ALIGN_CLASS: Record<NonNullable<FrameLayout["align"]>, string> = {
  start: "items-start",
  center: "items-center",
  end: "items-end",
  stretch: "items-stretch",
  // CSS has no align-items: space-between; DSL alias maps to center visually.
  between: "items-center",
}

export const layoutToClassAndStyle = (
  layout?: FrameLayout
): { className: string; style: CSSProperties } => {
  if (!layout) {
    return { className: "", style: {} }
  }

  const classes: string[] = []
  const style: CSSProperties = {}

  if (layout.direction === "row") {
    classes.push("flex-row")
  } else if (layout.direction === "column") {
    classes.push("flex-col")
  }

  if (layout.justify) {
    const cls = JUSTIFY_CLASS[layout.justify]
    if (cls) classes.push(cls)
  }

  if (layout.align) {
    const cls = ALIGN_CLASS[layout.align]
    if (cls) classes.push(cls)
  }

  if (layout.gap !== undefined) {
    style.gap = typeof layout.gap === "number" ? `${layout.gap}px` : layout.gap
  }

  if (layout.padding !== undefined) {
    style.padding = layout.padding
  }

  if (layout.margin !== undefined) {
    style.margin = layout.margin
  }

  if (layout.flex !== undefined) {
    style.flex = layout.flex
  }

  return {
    className: classes.join(" "),
    style,
  }
}
