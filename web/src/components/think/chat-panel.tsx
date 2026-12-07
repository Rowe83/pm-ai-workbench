"use client"

import { useEffect, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { DeltaCard } from "@/components/think/delta-card"
import { ConclusionPathBanner } from "@/components/think/conclusion-path-banner"
import { PickedBar } from "@/components/think/picked-bar"
import { ThinkAssistantSections } from "@/components/think/think-assistant-sections"
import { appToast } from "@/components/shell/app-toast"
import type {
  ChatMessageView,
  ChatThreadView,
} from "@/components/think/thread-view"
import { pickPointLabel } from "@/lib/think/pick-point"
import { cn } from "@/lib/utils"

type ChatPanelProps = {
  thread: ChatThreadView
  asideOpen: boolean
  sending: boolean
  decisionCount: number
  deltaBusyId: string | null
  onToggleAside: () => void
  onSend: (text: string) => Promise<boolean>
  onTogglePick: (point: string) => void
  onClearPicks: () => void
  onCreateNeed: () => void
  onAcceptDelta: (messageId: string) => void
  onRejectDelta: (messageId: string) => void
}

const modes = [
  { key: "solo", label: "单模型", hint: "一个助手陪你把问题聊透，最快" },
  { key: "compare", label: "多模型", hint: "P0.5" },
  { key: "debate", label: "辩论", hint: "P0.5" },
  { key: "panel", label: "专家团", hint: "P0.5" },
] as const

const pickKey = (message: ChatMessageView) => message.id

const pickLabel = (message: ChatMessageView | undefined, fallback: string) => {
  if (!message) return fallback
  if (message.role === "delta") {
    const first = message.decided[0]?.text || message.pending[0]?.text || ""
    return first.slice(0, 12).trim() || fallback
  }
  const snippet = message.text.slice(0, 12).trim()
  return snippet || fallback
}

export const ChatPanel = ({
  thread,
  asideOpen,
  sending,
  decisionCount,
  deltaBusyId,
  onToggleAside,
  onSend,
  onTogglePick,
  onClearPicks,
  onCreateNeed,
  onAcceptDelta,
  onRejectDelta,
}: ChatPanelProps) => {
  const [draft, setDraft] = useState("")
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const endRef = useRef<HTMLDivElement>(null)
  const wasSending = useRef(false)

  const lastMessage = thread.messages.at(-1)
  const lastText =
    lastMessage?.role === "me" || lastMessage?.role === "ai"
      ? lastMessage.text
      : undefined

  useEffect(() => {
    if (wasSending.current && !sending) {
      inputRef.current?.focus()
    }
    wasSending.current = sending
  }, [sending])

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" })
  }, [thread.messages, sending, lastText])

  useEffect(() => {
    const el = inputRef.current
    if (!el) return
    el.style.height = "auto"
    el.style.height = `${Math.min(el.scrollHeight, 144)}px`
  }, [draft])

  const handleSend = async () => {
    const text = draft.trim()
    if (!text || sending) return
    const ok = await onSend(text)
    if (ok) setDraft("")
  }

  const pickedLabels = thread.picked.map((id) =>
    pickPointLabel(id, (messageId) => {
      const message = thread.messages.find((item) => item.id === messageId)
      return message ? pickLabel(message, messageId.slice(0, 8)) : null
    })
  )

  const handleModeClick = (key: string) => {
    if (key === "solo") return
    appToast.info("圆桌模式", "P0 仅单模型；多模型 / 辩论 / 专家团属 P0.5")
  }

  return (
    <section
      className="flex h-full min-h-0 flex-col overflow-hidden rounded-[10px] border border-border bg-background shadow-sm"
      aria-label="会话主区"
    >
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 py-4">
        {thread.messages.length === 0 ? (
          <div className="rounded-xl bg-muted px-4 py-5 text-[12.8px] leading-relaxed text-muted-foreground">
            这条对话还是空的。直接说你想解决什么问题——先确认最痛的一环、不改会怎样、这期要做到什么程度。
          </div>
        ) : (
          thread.messages.map((message, index) => {
            if (message.role === "delta") {
              return (
                <DeltaCard
                  key={message.id}
                  decided={message.decided}
                  pending={message.pending}
                  status={message.status}
                  busy={deltaBusyId !== null}
                  resolving={deltaBusyId === message.id}
                  onAccept={() => onAcceptDelta(message.id)}
                  onReject={() => onRejectDelta(message.id)}
                />
              )
            }

            const isMe = message.role === "me"
            const point = pickKey(message)
            const picked = thread.picked.includes(point)

            return (
              <div key={message.id} className="flex gap-2.5">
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
                        ? "bg-[#ececee] text-foreground whitespace-pre-wrap"
                        : "bg-muted text-foreground"
                    )}
                  >
                    {isMe ? (
                      message.text
                    ) : (
                      <ThinkAssistantSections
                        content={message.text}
                        messageId={point}
                        pickedIds={thread.picked}
                        onTogglePick={onTogglePick}
                      />
                    )}
                  </div>
                  {!isMe ? (
                    <button
                      type="button"
                      onClick={() => onTogglePick(point)}
                      className="mt-1.5 text-[11.5px] text-muted-foreground hover:text-foreground"
                      aria-label={
                        picked
                          ? `取消挑点：消息 ${index + 1}`
                          : `收进挑点：消息 ${index + 1}`
                      }
                    >
                      {picked ? "✓ 已收进" : "＋ 收进"}
                    </button>
                  ) : null}
                </div>
              </div>
            )
          })
        )}
        <div ref={endRef} aria-hidden />
      </div>

      <ConclusionPathBanner pickedCount={thread.picked.length} />
      <PickedBar
        picked={thread.picked}
        labels={pickedLabels}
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
            ref={inputRef}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault()
                void handleSend()
              }
            }}
            rows={1}
            placeholder="继续追问，或换个角度质询…"
            aria-label="输入消息"
            aria-busy={sending}
            readOnly={sending}
            className="max-h-[144px] min-h-[38px] flex-1 resize-none overflow-y-auto rounded-xl bg-muted px-3 py-2 text-[12.8px] outline-none focus:bg-background focus:ring-1 focus:ring-foreground read-only:opacity-70"
          />
          <Button
            type="button"
            onClick={() => void handleSend()}
            disabled={sending}
            className="h-[38px] rounded-xl px-4 text-[12.5px]"
            aria-label="发送"
          >
            {sending ? "发送中…" : "发送"}
          </Button>
          <span className="sr-only" aria-live="polite">
            {sending ? "正在发送" : ""}
          </span>
        </div>
      </div>
    </section>
  )
}
