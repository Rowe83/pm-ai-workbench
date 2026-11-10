"use client"

import { useEffect, useState } from "react"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { ApiError } from "@/lib/api"
import { fetchCitations, type Citation } from "@/lib/library"

type CitationsSheetProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  itemId: string | null
  itemTitle?: string
}

export const CitationsSheet = ({
  open,
  onOpenChange,
  itemId,
  itemTitle,
}: CitationsSheetProps) => {
  const [rows, setRows] = useState<Citation[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open || !itemId) return
    let cancelled = false
    setLoading(true)
    setError(null)
    fetchCitations(itemId)
      .then((data) => {
        if (!cancelled) setRows(data)
      })
      .catch((err: unknown) => {
        if (cancelled) return
        setRows([])
        setError(err instanceof ApiError ? err.detail : "加载引用失败")
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [open, itemId])

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full sm:max-w-md">
        <SheetHeader>
          <SheetTitle>查看引用</SheetTitle>
          <SheetDescription>
            {itemTitle ? `「${itemTitle}」` : "当前条目"}被哪些结论 / 需求引用
          </SheetDescription>
        </SheetHeader>

        <div className="mt-5">
          {loading ? (
            <p className="text-[12.5px] text-muted-foreground">加载中…</p>
          ) : null}
          {error ? (
            <p className="text-[12.5px] text-destructive">{error}</p>
          ) : null}
          {!loading && !error && rows.length === 0 ? (
            <p className="text-[12.5px] text-muted-foreground">暂无引用记录</p>
          ) : null}
          {!loading && rows.length > 0 ? (
            <ul className="divide-y divide-border rounded-lg border border-border">
              {rows.map((row) => (
                <li key={row.id} className="px-3 py-2.5 text-[12.5px]">
                  <div className="font-medium">
                    {row.consumer_type} · {row.consumer_id}
                  </div>
                  <div className="mt-1 text-[11.5px] text-muted-foreground">
                    {new Date(row.created_at).toLocaleString("zh-CN")}
                  </div>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </SheetContent>
    </Sheet>
  )
}
