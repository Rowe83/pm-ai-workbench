"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { PickedBar } from "@/components/think/picked-bar"
import { appToast } from "@/components/shell/app-toast"
import type { ChatMessage, Thread } from "@/lib/mock"
import { cn } from "@/lib/utils"

type ChatPanelProps = {
  thread: Thread
  asideOpen: boolean
  decisionCount: number
  onToggleAside: () => void
  onSend: (text: string) => void
  onTogglePick: (point: string) => void
  onClearPicks: () => void
  onCreateNeed: () => void
}

const modes = [
  { key: "solo", label: "单模型", hint: "一个助手陪你把问题聊透，最快" },
  { key: "compare", label: "多模型", hint: "P0.5" },
  { key: "debate", label: "辩论", hint: "P0.5" },
  { key: "panel", label: "专家团", hint: "P0.5" },
] as const

const pickKey = (message: ChatMessage, index: number) =>
  message.text.slice(0, 24) || `msg-${index}`

export const ChatPanel = ({
  thread,
  asideOpen,
  decisionCount,
  onToggleAside,
  onSend,
  onTogglePick,
  onClearPicks,
  onCreateNeed,
}: ChatPanelProps) => {
  const [draft, setDraft] = useState("")

  const handleSend = () => {
    const text = draft.trim()
    if (!text) return
    onSend(text)
    setDraft("")
  }

  const handleModeClick = (key: string) => {
    if (key === "solo") return
    appToast.info("圆桌模式", "P0 仅单模型；多模型 / 辩论 / 专家团属 P0.5")
  }

  return (
    <section
      className="flex h-full min-h-[480px] flex-col overflow-hidden rounded-[10px] border border-border bg-background shadow-sm"
      aria-label="会话主区"
    >
      <div className="min-h-0 flex-1 space-y-4 overflow-auto px-4 py-4">
        {thread.messages.length === 0 ? (
          <div className="rounded-xl bg-muted px-4 py-5 text-[12.8px] leading-relaxed text-muted-foreground">
            这条对话还是空的。直接说你想解决什么问题——先确认最痛的一环、不改会怎样、这期要做到什么程度。
          </div>
        ) : (
          thread.messages.map((message, index) => {
            const isMe = message.role === "me"
            const point = pickKey(message, index)
            const picked = thread.picked.includes(point)

            return (
              <div key={`${message.role}-${index}`} className="flex gap-2.5">
                <div
                  className={cn(
                    "grid h-7 w-7 shrink-0 place-items-center rounded-full text-[11px] font-semibold",
                    isMe
                      ? "bg-secondary text-foreground"
                      : "bg-muted text-muted-foreground"
                  )}
                  aria-hidden
                >
                  {isMe ? "江" : "AI"}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="mb-1 text-[11.5px] text-muted-foreground">
                    {isMe ? "你" : "助手"}
                  </div>
                  <div
                    className={cn(
                      "rounded-xl px-3.5 py-2.5 text-[12.8px] leading-relaxed",
                      isMe
                        ? "bg-[#ececee] text-foreground"
                        : "bg-muted text-foreground"
                    )}
                  >
                    {message.text}
                  </div>
                  {!isMe && message.role === "ai" ? (
                    <button
                      type="button"
                      onClick={() => onTogglePick(point)}
                      className="mt-1.5 text-[11.5px] text-muted-foreground hover:text-foreground"
                      aria-label={picked ? "取消挑点" : "收进挑点"}
                    >
                      {picked ? "✓ 已收进" : "＋ 收进"}
                    </button>
                  ) : null}
                </div>
              </div>
            )
          })
        )}
      </div>

      <PickedBar
        picked={thread.picked}
        onClear={onClearPicks}
        onCreateNeed={onCreateNeed}
      />

      <div className="border-t border-border px-3 py-2.5">
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <div className="flex rounded-lg bg-muted p-0.5">
            {modes.map((mode) => (
              <button
                key={mode.key}
                type="button"
                onClick={() => handleModeClick(mode.key)}
                className={cn(
                  "h-7 rounded-md px-2.5 text-[12px]",
                  thread.mode === mode.key
                    ? "bg-background font-medium text-foreground shadow-sm"
                    : "text-muted-foreground"
                )}
                aria-pressed={thread.mode === mode.key}
              >
                {mode.label}
              </button>
            ))}
          </div>
          <span className="text-[11.5px] text-muted-foreground">
            {modes[0].hint}
          </span>
          <button
            type="button"
            onClick={onToggleAside}
            className="ml-auto text-[12px] text-muted-foreground hover:text-foreground"
            aria-expanded={asideOpen}
            aria-label={asideOpen ? "收起右侧参考" : "展开右侧参考"}
          >
            {decisionCount > 0
              ? `结论 ${decisionCount}`
              : "还没有结论"}{" "}
            {asideOpen ? "‹" : "›"}
          </button>
        </div>
        <div className="flex items-end gap-2">
          <textarea
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault()
                handleSend()
              }
            }}
            rows={1}
            placeholder="继续追问，或换个角度质询…"
            aria-label="输入消息"
            className="min-h-[38px] flex-1 resize-none rounded-xl bg-muted px-3 py-2 text-[12.8px] outline-none focus:bg-background focus:ring-1 focus:ring-foreground"
          />
          <Button
            type="button"
            onClick={handleSend}
            className="h-[38px] rounded-xl px-4 text-[12.5px]"
            aria-label="发送"
          >
            发送
          </Button>
        </div>
      </div>
    </section>
  )
}
