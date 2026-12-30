"use client"

import { SquarePen } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import type { ConversationThreadsProps } from "@/components/studio/conversation/types"

export const ConversationThreads = ({
  threads,
  activeThreadId,
  loading,
  onOpenThread,
  onNewThread,
}: ConversationThreadsProps) => (
  <nav
    data-testid="conversation-threads"
    aria-label="近期会话"
    className="hidden w-[224px] flex-none flex-col gap-1 overflow-auto border-r border-border bg-gradient-to-b from-[#f0f4fe] to-[#eef3fb] p-3 md:flex"
  >
    {onNewThread ? (
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="justify-start"
        onClick={onNewThread}
      >
        <SquarePen className="size-4" aria-hidden="true" />
        新对话
      </Button>
    ) : null}
    <p className="px-2 pb-1 pt-4 text-[12px] text-muted-foreground">
      最近对话
    </p>
    {loading && threads.length === 0 ? (
      <p className="px-2 text-[13px] text-muted-foreground">加载中</p>
    ) : null}
    {threads.map((item) => {
      const active = item.threadId === activeThreadId
      return (
        <button
          key={item.threadId}
          type="button"
          data-thread-id={item.threadId}
          aria-current={active ? "true" : undefined}
          onClick={() => onOpenThread?.(item.threadId)}
          className={cn(
            "block truncate rounded-[9px] px-3 py-2 text-left text-[13px] transition",
            active
              ? "bg-accent font-medium text-foreground"
              : "text-muted-foreground hover:bg-accent/60 hover:text-foreground"
          )}
        >
          {item.title}
        </button>
      )
    })}
  </nav>
)
