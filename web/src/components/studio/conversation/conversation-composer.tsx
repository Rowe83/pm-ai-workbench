"use client"

import { useRef, useState } from "react"
import {
  ArrowUp,
  CornerDownLeft,
  Orbit,
  Sparkles,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { shouldSubmitOnEnter } from "@/components/studio/conversation/conversation-logic"
import type { ConversationComposerProps } from "@/components/studio/conversation/types"

export const ConversationComposer = ({
  value,
  placeholder,
  suggestions,
  suggestionPlacement,
  bizLines,
  bizCode,
  submitting,
  ariaLabel = "聊需求",
  onChange,
  onSubmit,
  onBizChange,
}: ConversationComposerProps) => {
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const [composing, setComposing] = useState(false)

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const native = event.nativeEvent as KeyboardEvent
    const submitOnEnter = shouldSubmitOnEnter({
      key: event.key,
      shiftKey: event.shiftKey,
      isComposing: native.isComposing || composing,
    })
    if (!submitOnEnter) return
    event.preventDefault()
    onSubmit()
  }

  // 示例句只填入输入框并聚焦，绝不自动发送。
  const fillSuggestion = (text: string) => {
    onChange(text)
    textareaRef.current?.focus()
  }

  const suggestionRow =
    suggestions.length > 0 ? (
      <div
        className={
          suggestionPlacement === "below"
            ? "mt-3 flex flex-wrap justify-center gap-2"
            : "mb-1.5 flex flex-wrap gap-2"
        }
      >
        {suggestions.map((text, index) => (
          <button
            key={`${index}-${text}`}
            type="button"
            data-testid="conversation-suggestion"
            onClick={() => fillSuggestion(text)}
            className="inline-flex items-center gap-1.5 rounded-[9px] px-2.5 py-1 text-[13px] text-primary transition hover:bg-accent"
          >
            {suggestionPlacement === "below" ? (
              <Sparkles className="size-[15px]" aria-hidden="true" />
            ) : (
              <CornerDownLeft className="size-[15px]" aria-hidden="true" />
            )}
            {text}
          </button>
        ))}
      </div>
    ) : null

  return (
    <div
      data-testid="conversation-composer"
      className="mx-auto w-[min(740px,91%)] pb-4 pt-2 md:pb-5"
    >
      {suggestionPlacement === "above" ? suggestionRow : null}
      <div className="rounded-[20px] border border-[#d6e2f9] bg-white p-3.5 pb-2.5 shadow-[0_10px_36px_rgba(36,75,155,0.05)] focus-within:border-[#94affc]">
        <textarea
          ref={textareaRef}
          aria-label={ariaLabel}
          placeholder={placeholder}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={handleKeyDown}
          onCompositionStart={() => setComposing(true)}
          onCompositionEnd={() => setComposing(false)}
          className="block h-[58px] w-full resize-none bg-transparent px-1.5 py-1 text-[15px] leading-[1.6] outline-none placeholder:text-[#8a99af] md:h-[79px]"
        />
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1.5">
            <Orbit
              className="size-[18px] flex-none text-muted-foreground"
              aria-hidden="true"
            />
            {bizLines.length > 0 ? (
              <select
                aria-label="业务空间"
                value={bizCode ?? ""}
                onChange={(event) =>
                  onBizChange?.(event.target.value || null)
                }
                className="max-w-[130px] cursor-pointer bg-transparent text-[13px] text-muted-foreground outline-none"
              >
                {!bizCode ? <option value="">选择业务空间</option> : null}
                {bizLines.map((line) => (
                  <option key={line.code} value={line.code}>
                    {line.name}
                  </option>
                ))}
              </select>
            ) : null}
          </div>
          <Button
            type="button"
            size="icon"
            aria-label="发送"
            title="发送"
            disabled={submitting || !value.trim()}
            onClick={onSubmit}
            className="rounded-[12px] bg-primary"
          >
            <ArrowUp className="size-5" aria-hidden="true" />
          </Button>
        </div>
      </div>
      {suggestionPlacement === "below" ? suggestionRow : null}
    </div>
  )
}
