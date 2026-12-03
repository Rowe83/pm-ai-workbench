"use client"

import Link from "next/link"
import type { MouseEvent } from "react"
import { MessageSquare, Trash2 } from "lucide-react"
import type { RailThreadView } from "@/components/think/thread-view"
import { THREAD_ATTACHED_TEXT } from "@/lib/needs"
import { cn } from "@/lib/utils"

export { THREAD_ATTACHED_TEXT }

type ThreadRailItemProps = {
  thread: RailThreadView
  active: boolean
  onDelete?: (threadId: string) => void
}

export const ThreadRailItem = ({
  thread,
  active,
  onDelete,
}: ThreadRailItemProps) => {
  const attached = Boolean(thread.needId)

  const handleDeleteClick = (event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault()
    event.stopPropagation()
    onDelete?.(thread.id)
  }

  return (
    <li className="group relative">
      <Link
        href={`/think/${thread.id}`}
        title={`${thread.title} · 单模型`}
        aria-current={active ? "page" : undefined}
        className={cn(
          "block rounded-lg px-2.5 py-2 transition-colors",
          active ? "bg-sidebar-active" : "hover:bg-muted"
        )}
      >
        <div className="truncate pr-6 text-[12.6px] font-medium text-foreground">
          {thread.title}
        </div>
        <div className="mt-1 flex items-center gap-1.5 text-[11px] text-muted-foreground">
          <MessageSquare className="h-3 w-3 shrink-0" aria-hidden />
          {attached ? (
            <span
              className="rounded bg-secondary px-1 text-[10px] text-foreground"
              title="已挂到需求"
            >
              需
            </span>
          ) : null}
          {thread.status === "done" ? (
            <span
              className="h-1.5 w-1.5 rounded-full bg-success"
              title="已出结论"
              aria-hidden
            />
          ) : null}
          <span className="ml-auto">{thread.updated}</span>
        </div>
      </Link>
      {onDelete ? (
        <button
          type="button"
          onClick={handleDeleteClick}
          aria-disabled={attached ? "true" : undefined}
          aria-label={`删除会话 ${thread.title}`}
          title={attached ? THREAD_ATTACHED_TEXT : "删除会话"}
          className={cn(
            "absolute right-1.5 top-1.5 inline-flex h-5 w-5 items-center justify-center rounded text-muted-foreground opacity-0 transition-opacity",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            attached
              ? "cursor-not-allowed group-hover:opacity-50 focus-visible:opacity-50"
              : "group-hover:opacity-100 focus-visible:opacity-100 hover:bg-destructive/10 hover:text-destructive"
          )}
        >
          <Trash2 className="h-3 w-3" aria-hidden />
        </button>
      ) : null}
    </li>
  )
}
