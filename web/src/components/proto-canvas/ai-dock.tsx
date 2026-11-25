"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import type { ProtoElement } from "@/lib/proto"

type AiDockProps = {
  open: boolean
  element: ProtoElement | null
  onClose: () => void
  onOpen: () => void
  onSubmit: (message: string) => void
  nlDisabled?: boolean
  nlDisabledTip?: string
}

const chips = ["改成绿色", "圆角大一点", "文案改成「立即登录」", "置灰不可点"]

export const AiDock = ({
  open,
  element,
  onClose,
  onOpen,
  onSubmit,
  nlDisabled = false,
  nlDisabledTip,
}: AiDockProps) => {
  const [draft, setDraft] = useState("")
  const [log, setLog] = useState<string[]>([])

  if (!open) {
    return (
      <button
        type="button"
        onClick={onOpen}
        className="absolute bottom-4 right-4 rounded-full bg-foreground px-4 py-2 text-[12.5px] font-medium text-background shadow-lg"
        aria-label="打开 AI 修改"
      >
        AI 修改{element ? `「${element.name}」` : ""}
      </button>
    )
  }

  const handleSend = (message: string) => {
    if (nlDisabled) return
    const text = message.trim()
    if (!text) return
    if (!element) {
      setLog((items) => ["先选中一个元素，再让我改。", ...items])
      return
    }
    onSubmit(text)
    setLog((items) => [`→ ${text}`, ...items].slice(0, 6))
    setDraft("")
  }

  return (
    <div className="absolute inset-x-0 bottom-0 border-t border-border bg-background/95 p-3 backdrop-blur">
      <div className="mb-2 flex items-center justify-between">
        <div className="text-[12.5px] font-medium">
          AI 修改 · {element ? element.name : "未选中元素"}
        </div>
        <button
          type="button"
          className="text-[12px] text-muted-foreground hover:text-foreground"
          onClick={onClose}
          aria-label="关闭 AI dock"
        >
          收起
        </button>
      </div>
      {nlDisabled ? (
        <p className="mb-2 text-[11.5px] text-muted-foreground">
          {nlDisabledTip ?? "自然语言改稿暂不可用"}
        </p>
      ) : (
        <div className="mb-2 flex flex-wrap gap-1.5">
          {chips.map((chip) => (
            <button
              key={chip}
              type="button"
              className="rounded-full bg-muted px-2.5 py-1 text-[11.5px] text-muted-foreground hover:text-foreground"
              onClick={() => handleSend(chip)}
            >
              {chip}
            </button>
          ))}
        </div>
      )}
      {log.length > 0 ? (
        <div className="mb-2 max-h-16 space-y-1 overflow-auto text-[11.5px] text-muted-foreground">
          {log.map((line) => (
            <div key={line}>{line}</div>
          ))}
        </div>
      ) : null}
      <div className="flex gap-2">
        <input
          value={draft}
          disabled={nlDisabled}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault()
              handleSend(draft)
            }
          }}
          placeholder={
            nlDisabled
              ? (nlDisabledTip ?? "自然语言改稿暂不可用")
              : element
                ? `怎么改「${element.name}」？`
                : "先点选舞台上的元素"
          }
          aria-label="AI 修改输入"
          className="h-9 flex-1 rounded-lg bg-muted px-3 text-[12.5px] outline-none focus:bg-background focus:ring-1 focus:ring-foreground disabled:cursor-not-allowed disabled:opacity-60"
        />
        <Button
          type="button"
          size="sm"
          className="h-9"
          disabled={nlDisabled}
          onClick={() => handleSend(draft)}
        >
          发送
        </Button>
      </div>
    </div>
  )
}
