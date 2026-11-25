"use client"

import type {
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
  onSelect: (elementId: string) => void
}

const emptyCopy = ["尚未获得手机号，无法继续", "验证码已过期", "暂无内容"]
const loadingCopy = ["正在登录…", "正在校验验证码…", "加载中…"]

export const PhoneStage = ({
  doc,
  pageIndex,
  uiState,
  lofi,
  selectedElementId,
  onSelect,
}: PhoneStageProps) => {
  const page = doc.pages[pageIndex]
  const pageElements = page
    ? doc.elements.filter((item) => item.pageId === page.id)
    : []

  return (
    <div className="flex w-full max-w-[400px] flex-col items-center">
      <div className="mb-2 flex w-full justify-between text-[11px] text-muted-foreground">
        <span>
          {page?.name ?? "页面"} · {doc.viewport.w}×{doc.viewport.h} ·{" "}
          {lofi ? "线框" : "高保真"}
        </span>
        <span>
          四态：
          {{ default: "默认", empty: "空", error: "错", loading: "载" }[uiState]}
        </span>
      </div>
      <div
        className={cn(
          "w-[375px] overflow-hidden rounded-[13px] border border-[#eceeef] bg-white shadow-[0_10px_34px_rgba(20,26,32,0.11)]",
          lofi && "grayscale contrast-[0.96]"
        )}
      >
        <div className="flex h-6 items-center justify-between border-b border-[#f3f4f5] bg-[#fcfcfd] px-3 text-[9.5px] text-[#a3a9ad]">
          <span>9:41</span>
          <span>●●● ⌁</span>
        </div>
        {uiState === "empty" || uiState === "loading" ? (
          <div className="grid min-h-[300px] place-items-center px-6 text-center">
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
        ) : (
          <PageElements
            elements={pageElements}
            selectedElementId={selectedElementId}
            emphasizeError={uiState === "error"}
            onSelect={onSelect}
          />
        )}
      </div>
    </div>
  )
}

const PageElements = ({
  elements,
  selectedElementId,
  emphasizeError,
  onSelect,
}: {
  elements: ProtoElement[]
  selectedElementId: string | null
  emphasizeError: boolean
  onSelect: (elementId: string) => void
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
          onSelect={onSelect}
        />
      ))}
    </div>
  )
}

const ElementView = ({
  element,
  selected,
  emphasizeError,
  onSelect,
}: {
  element: ProtoElement
  selected: boolean
  emphasizeError: boolean
  onSelect: (elementId: string) => void
}) => {
  const orphan = !element.docClauseId
  const text = element.props.text ?? element.name
  const radius = element.props.radius ?? 9
  const color = element.props.color
  const background = element.props.background
  const borderColor = element.props.borderColor
  const fontSize = element.props.fontsize
  const height = element.props.height
  const disabled = element.props.disabled === true
  const borderStyle = borderColor
    ? {
        borderColor,
        borderWidth: 1,
        borderStyle: "solid" as const,
      }
    : {}

  let body: React.ReactNode
  switch (element.role) {
    case "title":
      body = (
        <h1
          className="text-[18px] font-semibold text-foreground"
          style={{
            fontSize: fontSize ?? 18,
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
      onSelect={onSelect}
    >
      {body}
    </Target>
  )
}

const Target = ({
  element,
  selected,
  orphan,
  onSelect,
  className,
  children,
}: {
  element: ProtoElement
  selected: boolean
  orphan?: boolean
  onSelect: (id: string) => void
  className?: string
  children: React.ReactNode
}) => (
  <button
    type="button"
    onClick={() => onSelect(element.id)}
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
