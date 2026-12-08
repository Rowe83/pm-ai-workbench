"use client"

import { useEffect, useState, type ReactNode } from "react"
import { Button } from "@/components/ui/button"
import type { ProtoElement } from "@/lib/proto"
import { cn } from "@/lib/utils"

const elementLabel = (element: ProtoElement): string => {
  const fromProps = element.props.text?.trim()
  if (fromProps) return fromProps
  return element.name
}

type AiDockProps = {
  open: boolean
  element: ProtoElement | null
  onClose: () => void
  onOpen: () => void
  onSubmit: (message: string) => void
  nlDisabled?: boolean
  nlDisabledTip?: string
  chips?: string[]
  requireElement?: boolean
  emptyElementTip?: string
  toolbar?: ReactNode
}

const DEFAULT_CHIPS = [
  "主色换成青绿",
  "这里加个说明文案",
  "这个块间距大一点",
  "和手机号框对齐",
]

const HINT_TEXT =
  "在画布上点一个元素，然后直接说要怎么改——比如「按钮改成绿色」「圆角大一点」「文案改成立即登录」。"

type LogLine = {
  id: string
  text: string
}

const nextLogLine = (text: string): LogLine => ({
  id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
  text,
})

const SparkleIcon = () => (
  <svg
    aria-hidden
    viewBox="0 0 16 16"
    className="h-3.5 w-3.5 shrink-0"
    fill="currentColor"
  >
    <path d="M8 1.2l1.1 3.4L12.5 5.7 9.1 6.8 8 10.2 6.9 6.8 3.5 5.7l3.4-1.1L8 1.2zm4.8 6.4l.7 2.1 2.1.7-2.1.7-.7 2.1-.7-2.1-2.1-.7 2.1-.7.7-2.1zM3.2 9.6l.5 1.5 1.5.5-1.5.5-.5 1.5-.5-1.5-1.5-.5 1.5-.5.5-1.5z" />
  </svg>
)

export const AiDock = ({
  open,
  element,
  onClose,
  onOpen,
  onSubmit,
  nlDisabled = false,
  nlDisabledTip,
  chips = DEFAULT_CHIPS,
  requireElement = true,
  emptyElementTip = "先选中一个元素，再让我改。",
  toolbar,
}: AiDockProps) => {
  const [draft, setDraft] = useState("")
  const [log, setLog] = useState<LogLine[]>([])
  const label = element ? elementLabel(element) : null

  useEffect(() => {
    // Force placeholder/label refresh when selection or its text changes.
    setDraft("")
  }, [element?.id, label])

  if (!open) {
    return (
      <button
        type="button"
        onClick={onOpen}
        className="absolute bottom-4 right-4 z-20 flex items-center gap-1.5 rounded-full bg-foreground px-4 py-2 text-[12.5px] font-medium text-background shadow-lg"
        aria-label="打开 AI 修改"
      >
        <SparkleIcon />
        AI 修改{label ? `「${label}」` : ""}
      </button>
    )
  }

  const handleSend = (message: string) => {
    if (nlDisabled) return
    const text = message.trim()
    if (!text) return
    if (requireElement && !element) {
      setLog((items) =>
        [nextLogLine(emptyElementTip), ...items].slice(0, 6)
      )
      return
    }
    onSubmit(text)
    setLog((items) => [nextLogLine(`→ ${text}`), ...items].slice(0, 6))
    setDraft("")
  }

  const selectionLabel = label ?? "未选中元素"
  const placeholder = nlDisabled
    ? (nlDisabledTip ?? "自然语言改稿暂不可用")
    : label
      ? `怎么改「${label}」？`
      : "先在画布上点一个元素"

  return (
    <div
      className="absolute bottom-4 right-4 z-20 flex w-[min(360px,calc(100%-2rem))] flex-col overflow-hidden rounded-2xl border border-border/80 bg-background shadow-[0_12px_40px_rgba(15,23,42,0.14)]"
      role="dialog"
      aria-label="AI 修改"
    >
      <div className="flex items-center gap-2 border-b border-border/70 px-3.5 py-2.5">
        <div className="flex min-w-0 flex-1 items-center gap-1.5">
          <SparkleIcon />
          <span className="shrink-0 text-[13px] font-semibold text-foreground">
            AI 修改
          </span>
          <span
            className={cn(
              "truncate rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground",
              element && "bg-foreground/5 text-foreground"
            )}
            title={selectionLabel}
          >
            {selectionLabel}
          </span>
        </div>
        <button
          type="button"
          className="shrink-0 text-[12px] text-muted-foreground hover:text-foreground"
          onClick={onClose}
          aria-label="收起 AI 修改"
        >
          收起
        </button>
      </div>

      <div className="flex max-h-[280px] flex-col gap-2.5 overflow-y-auto px-3.5 py-3">
        {toolbar}
        {nlDisabled ? (
          <p className="rounded-xl bg-muted px-3 py-2.5 text-[12px] leading-relaxed text-muted-foreground">
            {nlDisabledTip ?? "自然语言改稿暂不可用"}
          </p>
        ) : (
          <>
            <div className="rounded-xl bg-muted/80 px-3 py-2.5 text-[12px] leading-relaxed text-muted-foreground">
              {HINT_TEXT}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {chips.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  className="rounded-full border border-border bg-background px-2.5 py-1 text-[11.5px] text-muted-foreground transition-colors hover:border-foreground/30 hover:text-foreground"
                  onClick={() => handleSend(chip)}
                >
                  {chip}
                </button>
              ))}
            </div>
          </>
        )}
        {log.length > 0 ? (
          <div className="space-y-1 text-[11.5px] text-muted-foreground">
            {log.map((line) => (
              <div key={line.id}>{line.text}</div>
            ))}
          </div>
        ) : null}
      </div>

      <div className="flex items-center gap-2 border-t border-border/70 px-3.5 py-2.5">
        <input
          key={element?.id ?? "no-element"}
          value={draft}
          disabled={nlDisabled}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault()
              handleSend(draft)
            }
          }}
          placeholder={placeholder}
          aria-label="AI 修改输入"
          className="h-9 min-w-0 flex-1 rounded-xl border border-border bg-background px-3 text-[12.5px] outline-none placeholder:text-muted-foreground/80 focus:border-foreground/40 disabled:cursor-not-allowed disabled:opacity-60"
        />
        <Button
          type="button"
          size="sm"
          className="h-9 shrink-0 rounded-full bg-foreground px-4 text-background hover:bg-foreground/90"
          disabled={nlDisabled}
          onClick={() => handleSend(draft)}
        >
          发送
        </Button>
      </div>
    </div>
  )
}
