"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { appToast } from "@/components/shell/app-toast"
import { ShellPage } from "@/components/shell/shell-page"
import {
  addInboxItem,
  mockDb,
  promoteInboxToNeed,
  recalculateInboxRice,
  tagInboxItem,
} from "@/lib/mock"
import { cn } from "@/lib/utils"

type InboxViewProps = {
  embedded?: boolean
}

export const InboxView = ({ embedded = false }: InboxViewProps) => {
  const router = useRouter()
  const [, setTick] = useState(0)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [title, setTitle] = useState("")
  const refresh = () => setTick((value) => value + 1)

  const handleTag = (id: string) => {
    tagInboxItem(id)
    refresh()
    appToast.success("已打标", "并给出 RICE 建议")
  }

  const handleToChat = (id: string) => {
    try {
      const needId = promoteInboxToNeed(id)
      refresh()
      appToast.success("已拉成需求", "先聊清楚再画")
      router.push(`/make/${needId}`)
    } catch {
      appToast.error("线索不存在")
    }
  }

  const handleRice = () => {
    const count = recalculateInboxRice()
    refresh()
    appToast.success(`已按最新公式重算 ${count} 条 RICE`)
  }

  const handleSave = () => {
    try {
      addInboxItem(title)
      setTitle("")
      setSheetOpen(false)
      refresh()
      appToast.success("已录入待判断")
    } catch {
      appToast.info("先写个标题")
    }
  }

  const body = (
    <>
      <div
        className={
          embedded
            ? "mb-4 flex flex-wrap items-center justify-between gap-2"
            : "mb-6 flex flex-wrap items-end justify-between gap-3"
        }
      >
        <div>
          {!embedded ? (
            <>
              <div className="text-[12px] text-muted-foreground">
                <Link href="/today" className="hover:underline">
                  首页
                </Link>{" "}
                / 待判断
              </div>
              <h1 className="mt-1 text-[22px] font-semibold tracking-tight">
                待判断
              </h1>
            </>
          ) : null}
          <p
            className={cn(
              "text-[12.8px] text-muted-foreground",
              !embedded && "mt-1"
            )}
          >
            {mockDb.inbox.length} 条 · 已做一次去重，2 条疑似重复
          </p>
        </div>
        <div className="flex gap-2">
          <Button type="button" variant="outline" size="sm" onClick={handleRice}>
            重算 RICE
          </Button>
          <Button type="button" size="sm" onClick={() => setSheetOpen(true)}>
            ＋ 录入
          </Button>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-border bg-background">
        {mockDb.inbox.length === 0 ? (
          <p className="px-4 py-10 text-center text-[13px] text-muted-foreground">
            暂无待判断。录入一条线索，或等飞书同步。
          </p>
        ) : (
          <ul>
            {mockDb.inbox.map((item) => (
              <li
                key={item.id}
                className="flex flex-wrap items-center gap-3 border-b border-border px-4 py-3.5 last:border-b-0"
              >
                <span
                  className="h-2 w-2 shrink-0 rounded-full bg-primary"
                  aria-hidden
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-[12.8px] font-medium">
                    {item.chatId ? (
                      <Link
                        href={`/think/${item.chatId}`}
                        className="hover:underline"
                      >
                        {item.title}
                      </Link>
                    ) : (
                      <span>{item.title}</span>
                    )}
                    <span
                      className={cn(
                        "rounded px-1.5 text-[10.5px] font-medium",
                        item.tag === "已打标"
                          ? "bg-success/10 text-success"
                          : "bg-muted text-muted-foreground"
                      )}
                    >
                      {item.tag}
                    </span>
                  </div>
                  <div className="mt-1 text-[11.5px] text-muted-foreground">
                    {item.source} · 建议 {item.rice}
                  </div>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7"
                  onClick={() => handleTag(item.id)}
                >
                  打标
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7"
                  onClick={() => handleToChat(item.id)}
                >
                  去聊需求
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent>
          <SheetHeader>
            <SheetTitle>录入需求</SheetTitle>
          </SheetHeader>
          <p className="mt-2 text-[12.5px] text-muted-foreground">
            一句话也行，系统会补全字段
          </p>
          <Input
            className="mt-4"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="例如：退款按钮重复提交"
            aria-label="线索标题"
            onKeyDown={(event) => {
              if (event.key === "Enter") handleSave()
            }}
          />
          <div className="mt-4 flex gap-2">
            <Button type="button" size="sm" onClick={handleSave}>
              保存
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setSheetOpen(false)}
            >
              取消
            </Button>
          </div>
        </SheetContent>
      </Sheet>
    </>
  )
  if (embedded) return body
  return <ShellPage>{body}</ShellPage>
}
