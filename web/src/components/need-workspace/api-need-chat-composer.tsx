"use client"

import { useCallback, useState } from "react"
import { Button } from "@/components/ui/button"
import type { NeedMessagePostBody } from "@/lib/needs"

type ApiNeedChatComposerProps = {
  disabled?: boolean
  onSend: (body: NeedMessagePostBody) => Promise<void>
}

const SHORTCUTS = [
  {
    label: "生成原型",
    body: {
      content: "生成原型",
      client_command: "gen_proto" as const,
    },
  },
  {
    label: "定稿原型",
    body: {
      content: "定稿原型",
      client_command: "finalize_proto" as const,
    },
  },
  {
    label: "出文档",
    body: {
      content: "出文档",
      client_command: "gen_doc" as const,
    },
  },
] as const

export const ApiNeedChatComposer = ({
  disabled = false,
  onSend,
}: ApiNeedChatComposerProps) => {
  const [draft, setDraft] = useState("")
  const [sending, setSending] = useState(false)

  const isDisabled = disabled || sending

  const handleSendText = useCallback(async () => {
    const content = draft.trim()
    if (!content || isDisabled) return
    setSending(true)
    try {
      await onSend({ content })
      setDraft("")
    } catch {
      // Parent already surfaces send errors inline.
    } finally {
      setSending(false)
    }
  }, [draft, isDisabled, onSend])

  const handleShortcut = useCallback(
    async (body: NeedMessagePostBody) => {
      if (isDisabled) return
      setSending(true)
      try {
        await onSend(body)
      } catch {
        // Parent already surfaces send errors inline.
      } finally {
        setSending(false)
      }
    },
    [isDisabled, onSend]
  )

  return (
    <div className="border-t border-border px-3 py-2.5">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <div className="flex rounded-lg bg-muted p-0.5">
          {SHORTCUTS.map((shortcut) => (
            <button
              key={shortcut.label}
              type="button"
              disabled={isDisabled}
              className="h-7 rounded-md px-2.5 text-[12px] text-muted-foreground hover:bg-background hover:text-foreground disabled:opacity-50"
              onClick={() => void handleShortcut(shortcut.body)}
            >
              {shortcut.label}
            </button>
          ))}
        </div>
        <span className="text-[11.5px] text-muted-foreground">
          也可直接输入需求补充
        </span>
      </div>
      <div className="flex items-end gap-2">
        <textarea
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault()
              void handleSendText()
            }
          }}
          rows={1}
          disabled={isDisabled}
          placeholder="接着聊：改需求、生成原型、出文档…"
          aria-label="需求会话输入"
          className="min-h-[38px] flex-1 resize-none rounded-xl bg-muted px-3 py-2 text-[12.8px] outline-none focus:bg-background focus:ring-1 focus:ring-foreground disabled:opacity-50"
        />
        <Button
          type="button"
          className="h-[38px] rounded-xl px-4 text-[12.5px]"
          disabled={isDisabled || !draft.trim()}
          onClick={() => void handleSendText()}
        >
          发送
        </Button>
      </div>
    </div>
  )
}