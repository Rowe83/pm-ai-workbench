"use client"

import { useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { filterSearchIndex } from "@/lib/mock"
import { cn } from "@/lib/utils"

type CommandSearchProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export const CommandSearch = ({ open, onOpenChange }: CommandSearchProps) => {
  const router = useRouter()
  const [query, setQuery] = useState("")
  const hits = useMemo(() => {
    if (!open) return []
    return filterSearchIndex(query)
  }, [query, open])

  useEffect(() => {
    if (!open) setQuery("")
  }, [open])

  const handleGo = (href: string) => {
    onOpenChange(false)
    router.push(href)
  }

  const groups = useMemo(() => {
    const map = new Map<string, typeof hits>()
    hits.forEach((hit) => {
      const bucket = map.get(hit.group) ?? []
      bucket.push(hit)
      map.set(hit.group, bucket)
    })
    return Array.from(map.entries())
  }, [hits])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-0 overflow-hidden p-0 sm:max-w-lg">
        <DialogHeader className="sr-only">
          <DialogTitle>搜索</DialogTitle>
        </DialogHeader>
        <div className="border-b border-border px-3 py-2.5">
          <Input
            autoFocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="搜需求、对话、结论、条款、资料…"
            aria-label="全局搜索"
            className="border-0 shadow-none focus-visible:ring-0"
          />
        </div>
        <div className="max-h-[360px] overflow-auto px-2 py-2">
          {!groups.length ? (
            <div className="px-2 py-6 text-center text-[12.5px] text-muted-foreground">
              没有命中 · 试试「登录」「验证码」「退款」
            </div>
          ) : (
            groups.map(([group, items]) => (
              <div key={group} className="mb-2">
                <div className="px-2 py-1 text-[11px] font-semibold tracking-wide text-muted-foreground">
                  {group}
                </div>
                <ul>
                  {items.map((hit) => (
                    <li key={`${hit.group}-${hit.title}-${hit.href}`}>
                      <button
                        type="button"
                        className={cn(
                          "flex w-full flex-col rounded-md px-2.5 py-2 text-left hover:bg-muted"
                        )}
                        onClick={() => handleGo(hit.href)}
                      >
                        <span className="text-[12.8px] font-medium">
                          {hit.title}
                        </span>
                        <span className="text-[11.5px] text-muted-foreground">
                          {hit.detail}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))
          )}
        </div>
        <div className="border-t border-border px-3 py-2 text-[11px] text-muted-foreground">
          ⌘K 打开 · Enter 跳转 · Esc 关闭
        </div>
      </DialogContent>
    </Dialog>
  )
}

export const OPEN_SEARCH_EVENT = "pm:open-search"

export const openCommandSearch = () => {
  window.dispatchEvent(new Event(OPEN_SEARCH_EVENT))
}
