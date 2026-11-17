"use client"

import Link from "next/link"
import { MessageSquare, Search } from "lucide-react"
import type { RailThreadView } from "@/components/think/thread-view"
import { cn } from "@/lib/utils"

type ThreadRailProps = {
  activeId: string
  groups: { group: string; threads: RailThreadView[] }[]
  query: string
  total: number
  onQueryChange: (value: string) => void
  onCreate: () => void
}

export const ThreadRail = ({
  activeId,
  groups,
  query,
  total,
  onQueryChange,
  onCreate,
}: ThreadRailProps) => {
  return (
    <aside
      className="flex h-full min-h-0 flex-col overflow-hidden rounded-[10px] border border-border bg-background shadow-sm"
      aria-label="对话列表"
    >
      <button
        type="button"
        onClick={onCreate}
        className="m-2.5 flex h-8 items-center justify-center rounded-lg border border-border text-[12.5px] font-medium text-foreground transition-colors hover:bg-muted"
        aria-label="新建对话"
      >
        ＋ 新建对话
      </button>

      <label className="mx-2.5 mb-2 flex h-8 items-center gap-2 rounded-lg bg-muted px-2.5">
        <Search className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
        <input
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          placeholder="搜索对话"
          aria-label="搜索对话"
          className="w-full bg-transparent text-[12.5px] outline-none placeholder:text-muted-foreground"
        />
      </label>

      <div className="min-h-0 flex-1 overflow-auto px-1.5 pb-2">
        {groups.length === 0 ? (
          <div className="px-3 py-8 text-center text-[12px] leading-relaxed text-muted-foreground">
            没搜到对话
            <br />
            <span>换个词，或新建一个</span>
          </div>
        ) : (
          groups.map((group) => (
            <div key={group.group} className="mb-2">
              <div className="px-2.5 py-1.5 text-[11px] font-semibold text-muted-foreground">
                {group.group}
              </div>
              <ul>
                {group.threads.map((thread) => {
                  const active = thread.id === activeId
                  return (
                    <li key={thread.id}>
                      <Link
                        href={`/think/${thread.id}`}
                        title={`${thread.title} · 单模型`}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          "block rounded-lg px-2.5 py-2 transition-colors",
                          active
                            ? "bg-sidebar-active"
                            : "hover:bg-muted"
                        )}
                      >
                        <div className="truncate text-[12.6px] font-medium text-foreground">
                          {thread.title}
                        </div>
                        <div className="mt-1 flex items-center gap-1.5 text-[11px] text-muted-foreground">
                          <MessageSquare
                            className="h-3 w-3 shrink-0"
                            aria-hidden
                          />
                          {thread.needId ? (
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
                    </li>
                  )
                })}
              </ul>
            </div>
          ))
        )}
      </div>

      <div className="border-t border-border px-3 py-2 text-[11px] text-muted-foreground">
        {total} 个对话{query ? " · 筛选中" : ""}
      </div>
    </aside>
  )
}
