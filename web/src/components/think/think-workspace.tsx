"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { AsidePanel } from "@/components/think/aside-panel"
import { ChatPanel } from "@/components/think/chat-panel"
import { ThreadRail } from "@/components/think/thread-rail"
import { appToast } from "@/components/shell/app-toast"
import {
  appendThinkMessage,
  canCreateNeedFromThread,
  clearPickedPoints,
  createNeedFromThread,
  createSoloThread,
  listThreadsGrouped,
  mockDb,
  needName,
  togglePickedPoint,
} from "@/lib/mock"
import { cn } from "@/lib/utils"

type ThinkWorkspaceProps = {
  threadId: string
}

export const ThinkWorkspace = ({ threadId }: ThinkWorkspaceProps) => {
  const router = useRouter()
  const [revision, setRevision] = useState(0)
  const [query, setQuery] = useState("")
  const [asideOpen, setAsideOpen] = useState(true)
  const [createOpen, setCreateOpen] = useState(false)
  const [needTitle, setNeedTitle] = useState("")

  const thread = mockDb.threads[threadId]
  const decision = mockDb.decisions[threadId]
  void revision
  const groups = listThreadsGrouped(query)

  const bump = () => setRevision((value) => value + 1)

  if (!thread) {
    return (
      <div className="mx-auto max-w-[1120px] px-10 py-10">
        <h1 className="text-base font-semibold">对话不存在</h1>
        <p className="mt-2 text-xs text-muted-foreground">
          {`找不到 ${threadId}，回列表重选一条。`}
        </p>
        <Button asChild className="mt-4" size="sm">
          <Link href="/think/t1">回到聊需求</Link>
        </Button>
      </div>
    )
  }

  const handleCreateThread = () => {
    const id = createSoloThread()
    bump()
    router.push(`/think/${id}`)
    appToast.success("已新建对话")
  }

  const handleSend = (text: string) => {
    appendThinkMessage(threadId, text)
    bump()
  }

  const handleTogglePick = (point: string) => {
    const added = togglePickedPoint(threadId, point)
    bump()
    appToast.info(added ? "已收进" : "已取消", `共 ${thread.picked.length} 个点`)
  }

  const handleClearPicks = () => {
    clearPickedPoints(threadId)
    bump()
  }

  const handleOpenCreate = () => {
    if (!canCreateNeedFromThread(threadId)) {
      appToast.info(
        "还没有结论",
        "先聊出结论，或至少「＋收进」几个点，再生成需求"
      )
      return
    }
    setNeedTitle(thread.title.replace(/[？?]$/, ""))
    setCreateOpen(true)
  }

  const handleConfirmCreate = () => {
    try {
      const id = createNeedFromThread(threadId, needTitle)
      setCreateOpen(false)
      bump()
      appToast.success("已生成需求", "结论就在这条需求里，下一步：生成原型")
      router.push(`/make/${id}?tab=decision`)
    } catch {
      appToast.error("生成失败", "请先聊出结论或挑点")
    }
  }

  const existingNeed = mockDb.needs.find((need) => need.chatId === threadId)

  return (
    <div className="mx-auto max-w-[1280px] px-6 pb-10 pt-7 lg:px-10">
      <div className="mb-4 flex items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="mb-1 text-[12px] text-muted-foreground">
            <Link href="/today" className="hover:text-foreground">
              首页
            </Link>
            {" / 聊需求 / "}
            <b className="font-medium text-foreground">{thread.title}</b>
          </div>
          <h1 className="truncate text-base font-semibold tracking-tight text-foreground">
            {thread.title}
          </h1>
          <p className="mt-1 text-xs text-muted-foreground">
            {thread.needId
              ? `已挂到需求「${needName(thread.needId)}」`
              : "还没挂需求 · 聊透了再生成"}
            {" · 单模型"}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Button
            type="button"
            size="sm"
            className="h-[30px] rounded-[7px] text-[12.5px]"
            onClick={handleOpenCreate}
          >
            生成需求
          </Button>
        </div>
      </div>

      <div
        className={cn(
          "grid min-h-[calc(100dvh-11rem)] grid-cols-1 items-stretch gap-3.5",
          "md:grid-cols-[240px_minmax(0,1fr)]",
          asideOpen && "xl:grid-cols-[240px_minmax(0,1fr)_252px]"
        )}
      >
        <div className="min-h-0 md:h-full">
          <ThreadRail
            activeId={threadId}
            groups={groups}
            query={query}
            total={mockDb.threadOrder.length}
            onQueryChange={setQuery}
            onCreate={handleCreateThread}
          />
        </div>
        <div className="min-h-0 md:h-full">
          <ChatPanel
            thread={thread}
            asideOpen={asideOpen}
            decisionCount={decision?.decided.length ?? 0}
            onToggleAside={() => setAsideOpen((open) => !open)}
            onSend={handleSend}
            onTogglePick={handleTogglePick}
            onClearPicks={handleClearPicks}
            onCreateNeed={handleOpenCreate}
          />
        </div>
        {asideOpen ? (
          <div className="min-h-0 xl:h-full">
            <AsidePanel thread={thread} decision={decision} />
          </div>
        ) : null}
      </div>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>生成需求</DialogTitle>
            <DialogDescription>
              会新建一条需求记录，「结论」跟着需求走——不再是一个单独的门。
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-1">
            <Input
              value={needTitle}
              onChange={(event) => setNeedTitle(event.target.value)}
              aria-label="需求标题"
            />
            <div className="space-y-1.5 rounded-lg bg-muted px-3 py-2.5 text-[12px] text-muted-foreground">
              <div className="flex justify-between gap-3">
                <span>来源对话</span>
                <b className="text-foreground">{thread.title}</b>
              </div>
              <div className="flex justify-between gap-3">
                <span>已定结论</span>
                <b className="text-foreground">
                  {decision?.decided.length ?? 0} 条
                </b>
              </div>
              <div className="flex justify-between gap-3">
                <span>你挑中的点</span>
                <b className="text-foreground">{thread.picked.length} 个</b>
              </div>
            </div>
            {existingNeed ? (
              <p className="text-[12px] text-warning">
                这个对话已经生成过需求「{existingNeed.name}」，再生成会多一条并列需求。
              </p>
            ) : null}
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setCreateOpen(false)}
            >
              取消
            </Button>
            <Button type="button" onClick={handleConfirmCreate}>
              创建需求
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
