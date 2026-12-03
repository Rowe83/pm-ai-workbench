"use client"

import { Search } from "lucide-react"
import { ThreadRailItem } from "@/components/think/thread-rail-item"
import type { RailThreadView } from "@/components/think/thread-view"

type ThreadRailProps = {
  activeId: string
  groups: { group: string; threads: RailThreadView[] }[]
  query: string
  total: number
  onQueryChange: (value: string) => void
  onCreate: () => void
  onDeleteThread?: (threadId: string) => void
}

export const ThreadRail = ({
  activeId,
  groups,
  query,
  total,
  onQueryChange,
  onCreate,
  onDeleteThread,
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
                {group.threads.map((thread) => (
                  <ThreadRailItem
                    key={thread.id}
                    thread={thread}
                    active={thread.id === activeId}
                    onDelete={onDeleteThread}
                  />
                ))}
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
