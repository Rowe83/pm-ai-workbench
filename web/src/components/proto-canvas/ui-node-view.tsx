"use client"

import {
  createContext,
  useContext,
  type CSSProperties,
  type ReactNode,
} from "react"
import type { CanvasMode, FrameNode, FrameNodeType, ProtoDocument } from "@/lib/proto"
import { layoutToClassAndStyle } from "@/lib/proto/frame-layout"
import { cn } from "@/lib/utils"
import { renderPhase2Node } from "@/components/proto-canvas/ui-node-phase2"
import { IconGlyph } from "@/components/proto-canvas/ui-node-icons"
import {
  asBool,
  asString,
  selectedRing,
  styleFromNode,
  textVariantClass,
} from "@/components/proto-canvas/ui-node-utils"

/** When true, footer CTAs strip explicit width and use full-width layout. */
export const StickyFooterChildContext = createContext(false)

export const D2_TYPES = new Set<FrameNodeType>([
  "PageShell",
  "Container",
  "NavBar",
  "IconButton",
  "Text",
  "TextLink",
  "Button",
  "Card",
  "List",
  "ListItem",
  "Modal",
  "StickyFooter",
  "Badge",
  "AlertBox",
  "TabBar",
  "TabItem",
  "Grid",
  "KeyValueItem",
  "AgreementRow",
  "CheckboxRow",
])

type UiNodeViewProps = {
  node: FrameNode
  byId: Map<string, ProtoDocument["elements"][number]>
  selectedElementId: string | null
  emphasizeError: boolean
  canvasMode: CanvasMode
  onSelect: (elementId: string) => void
  onPreviewActivate?: (elementId: string) => void
  renderChild: (node: FrameNode) => ReactNode
}

export const UiNodeView = (viewProps: UiNodeViewProps) => {
  const {
    node,
    selectedElementId,
    canvasMode,
    onSelect,
    onPreviewActivate,
    renderChild,
  } = viewProps
  const children = node.children ?? []
  const laid = layoutToClassAndStyle(node.layout)
  const nodeStyle = { ...styleFromNode(node), ...laid.style }
  const props = node.props ?? {}
  const selectId = node.bindElementId ?? node.id
  const selected = selectedElementId === selectId
  const inStickyFooter = useContext(StickyFooterChildContext)

  const phase2 = renderPhase2Node(viewProps)
  if (phase2) {
    return phase2
  }

  const handleActivate = (
    event?: { stopPropagation: () => void }
  ) => {
    event?.stopPropagation()
    if (canvasMode === "preview") {
      onPreviewActivate?.(selectId)
      return
    }
    onSelect(selectId)
  }

  const childNodes = children.map((child) => (
    <div key={child.id}>{renderChild(child)}</div>
  ))

  const stickyFooterChildClass =
    node.layout?.direction === "row" ? "min-w-0 flex-1" : "w-full min-w-0"

  switch (node.type) {
    case "PageShell": {
      // Fixed chrome: NavBar top + StickyFooter bottom; only middle scrolls.
      const navs = children.filter((child) => child.type === "NavBar")
      const footers = children.filter((child) => child.type === "StickyFooter")
      const modals = children.filter((child) => child.type === "Modal")
      const middle = children.filter(
        (child) =>
          child.type !== "NavBar" &&
          child.type !== "StickyFooter" &&
          child.type !== "Modal"
      )
      return (
        <div
          className={cn(
            "relative flex h-full min-h-0 w-full flex-col bg-[#F5F7FA]",
            laid.className || "flex-col"
          )}
          style={nodeStyle}
          data-frame-type={node.type}
        >
          {navs.map((child) => (
            <div key={child.id} className="shrink-0">
              {renderChild(child)}
            </div>
          ))}
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            {middle.map((child) => (
              <div key={child.id}>{renderChild(child)}</div>
            ))}
          </div>
          {footers.map((child) => (
            <div key={child.id} className="shrink-0">
              {renderChild(child)}
            </div>
          ))}
          {modals.map((child) => (
            <div key={child.id}>{renderChild(child)}</div>
          ))}
        </div>
      )
    }

    case "Container":
      return (
        <div
          className={cn("flex w-full", laid.className || "flex-col")}
          style={nodeStyle}
          data-frame-type={node.type}
        >
          {childNodes}
        </div>
      )

    case "NavBar":
      return (
        <div
          className={cn(
            "flex h-[44px] w-full shrink-0 items-center justify-between border-b border-[#EBEDF0] bg-white px-3",
            laid.className
          )}
          style={nodeStyle}
          data-frame-type={node.type}
        >
          {childNodes}
        </div>
      )

    case "StickyFooter":
      return (
        <div
          className={cn(
            "flex w-full shrink-0 flex-col gap-2 border-t border-[#EBEDF0] bg-white px-4 py-3",
            laid.className
          )}
          style={nodeStyle}
          data-frame-type={node.type}
        >
          {children.map((child) => (
            <StickyFooterChildContext.Provider key={child.id} value>
              <div className={stickyFooterChildClass}>{renderChild(child)}</div>
            </StickyFooterChildContext.Provider>
          ))}
        </div>
      )

    case "Card":
      return (
        <div
          className={cn(
            "mx-4 flex flex-col gap-2 rounded-xl bg-white p-3.5 shadow-sm",
            laid.className
          )}
          style={nodeStyle}
          data-frame-type={node.type}
        >
          {childNodes}
        </div>
      )

    case "List":
      return (
        <div
          className={cn(
            "mx-4 overflow-hidden rounded-xl border border-[#EBEDF0] bg-white",
            laid.className || "flex-col"
          )}
          style={nodeStyle}
          data-frame-type={node.type}
        >
          {children.map((child, index) => (
            <div
              key={child.id}
              className={cn(index > 0 && "border-t border-[#F0F2F5]")}
            >
              {renderChild(child)}
            </div>
          ))}
        </div>
      )

    case "ListItem": {
      const title = asString(props.title, asString(props.text, "列表项"))
      const description = asString(props.description)
      const tag = asString(props.tag)
      return (
        <button
          type="button"
          onClick={handleActivate}
          className={cn(
            "flex w-full items-start gap-2 px-3.5 py-3 text-left",
            selectedRing(selected)
          )}
          data-frame-type={node.type}
          aria-pressed={selected}
          aria-label={title}
        >
          <span className="min-w-0 flex-1">
            <span className="block text-[13px] font-medium text-foreground">
              {title}
            </span>
            {description ? (
              <span className="mt-0.5 block text-[11.5px] text-muted-foreground">
                {description}
              </span>
            ) : null}
          </span>
          {tag ? (
            <span className="rounded bg-[#F5F7FA] px-1.5 py-0.5 text-[10.5px] text-muted-foreground">
              {tag}
            </span>
          ) : null}
        </button>
      )
    }

    case "Button": {
      const text = asString(props.text, "按钮")
      const variant = asString(props.variant, "primary")
      const disabled = asBool(props.disabled)
      const primary = variant === "primary" || variant === ""
      const buttonStyle: CSSProperties = { ...nodeStyle }
      if (inStickyFooter) {
        delete buttonStyle.width
      }
      const fullWidth =
        inStickyFooter || buttonStyle.width === undefined
      return (
        <button
          type="button"
          onClick={handleActivate}
          disabled={disabled && canvasMode === "preview"}
          className={cn(
            "grid h-10 place-items-center rounded-[9px] text-[13px] font-medium",
            fullWidth && "w-full",
            primary
              ? "bg-[#5b5bea] text-white"
              : "border border-[#EBEDF0] bg-white text-foreground",
            disabled && "opacity-45",
            selectedRing(selected)
          )}
          style={buttonStyle}
          data-frame-type={node.type}
          aria-pressed={selected}
          aria-label={text}
        >
          {text}
        </button>
      )
    }

    case "Text": {
      const text = asString(props.text, "文本")
      const variant = asString(props.variant, "body")
      return (
        <button
          type="button"
          onClick={handleActivate}
          className={cn(
            textVariantClass(variant),
            "block w-full rounded-md px-1 text-left",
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

    case "TextLink": {
      const text = asString(props.text, "链接")
      return (
        <button
          type="button"
          onClick={handleActivate}
          className={cn(
            "rounded-md px-1 text-[12px] text-[#5b5bea]",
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

    case "IconButton": {
      const label = asString(props.ariaLabel, "返回")
      const icon = asString(props.icon, "chevron-left")
      return (
        <button
          type="button"
          onClick={handleActivate}
          className={cn(
            "grid h-8 w-8 place-items-center rounded-md text-foreground",
            selectedRing(selected)
          )}
          style={nodeStyle}
          data-frame-type={node.type}
          aria-pressed={selected}
          aria-label={label}
        >
          <IconGlyph icon={icon} ariaLabel={label} />
        </button>
      )
    }

    case "TabBar":
      return (
        <div
          className={cn(
            "mx-4 flex items-center gap-1 rounded-lg bg-[#F0F2F5] p-1",
            laid.className
          )}
          style={nodeStyle}
          data-frame-type={node.type}
          role="tablist"
        >
          {children.map((child) => (
            <div key={child.id} className="min-w-0 flex-1">
              {renderChild(child)}
            </div>
          ))}
        </div>
      )

    case "TabItem": {
      const text = asString(props.text, asString(props.label, "标签"))
      const active = asBool(props.active)
      return (
        <button
          type="button"
          role="tab"
          aria-selected={active}
          aria-pressed={selected}
          onClick={handleActivate}
          className={cn(
            "grid h-8 w-full place-items-center rounded-md text-[12px]",
            active
              ? "bg-white font-medium text-foreground shadow-sm"
              : "text-muted-foreground",
            selectedRing(selected)
          )}
          style={nodeStyle}
          data-frame-type={node.type}
          aria-label={text}
        >
          {text}
        </button>
      )
    }

    case "Modal": {
      const title = asString(props.title, "弹窗")
      const body = asString(props.body, asString(props.text))
      const open = asBool(props.open, true)
      if (!open) return null
      return (
        <div
          className="absolute inset-0 z-10 flex items-center justify-center bg-black/45 px-6"
          data-frame-type={node.type}
        >
          <button
            type="button"
            onClick={handleActivate}
            className={cn(
              "w-full max-w-[300px] rounded-xl bg-white p-4 text-left shadow-lg",
              selectedRing(selected)
            )}
            style={nodeStyle}
            aria-pressed={selected}
            aria-label={title}
          >
            <div className="text-[14px] font-semibold text-foreground">
              {title}
            </div>
            {body ? (
              <p className="mt-2 text-[12.5px] leading-relaxed text-muted-foreground">
                {body}
              </p>
            ) : null}
            <div className="mt-3 flex justify-end">
              <span className="rounded-md bg-[#5b5bea] px-3 py-1.5 text-[12px] text-white">
                知道了
              </span>
            </div>
          </button>
        </div>
      )
    }

    default:
      return (
        <div
          className="rounded-md bg-muted/50 px-2 py-1 text-[11px] text-muted-foreground"
          data-frame-type={node.type}
        >
          {node.type}
        </div>
      )
  }
}
