"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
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
import {
  toChatThreadView,
  toRailThreadView,
} from "@/components/think/thread-view"
import {
  attachErrorMessage,
  defaultNeedTitle,
} from "@/components/think/attach-need-copy"
import { useAsideInjectState } from "@/components/think/use-aside-inject-state"
import { useDeltaActions } from "@/components/think/use-delta-actions"
import { appToast } from "@/components/shell/app-toast"
import { ApiError } from "@/lib/api"
import {
  attachNeed,
  createThread,
  getThread,
  groupThreadsByDay,
  listThreads,
  patchThread,
  postThreadMessage,
} from "@/lib/think"
import type { ThreadDetail, ThreadSummary } from "@/lib/think"
import { cn } from "@/lib/utils"

type ThinkWorkspaceProps = {
  threadId: string
}

type LoadState = "loading" | "ready" | "not_found" | "error"

const errorMessage = (error: unknown): string =>
  error instanceof ApiError ? error.detail : "请稍后重试"

/** 404 missing thread; 422 for non-UUID mock ids like t1 */
const isNotFound = (error: unknown): boolean =>
  error instanceof ApiError && (error.status === 404 || error.status === 422)

export const ThinkWorkspace = ({ threadId }: ThinkWorkspaceProps) => {
  const router = useRouter()
  const threadIdRef = useRef(threadId)
  const [query, setQuery] = useState("")
  const [asideOpen, setAsideOpen] = useState(true)
  const [sending, setSending] = useState(false)
  const [attaching, setAttaching] = useState(false)
  const [createOpen, setCreateOpen] = useState(false)
  const [needTitle, setNeedTitle] = useState("")
  const [loadState, setLoadState] = useState<LoadState>("loading")
  const [detail, setDetail] = useState<ThreadDetail | null>(null)
  const [threads, setThreads] = useState<ThreadSummary[]>([])
  const {
    defaultBizLineId,
    defaultBizLineName,
    selectedChunkIds,
    setSelectedChunkIds,
    retrieveQuery,
    setRetrieveQuery,
  } = useAsideInjectState(threadId)

  threadIdRef.current = threadId

  const {
    deltaBusyId,
    appendProposal,
    handleAcceptDelta,
    handleRejectDelta,
  } = useDeltaActions({ threadId, threadIdRef, setDetail })

  const refreshThreads = useCallback(async () => {
    try {
      const list = await listThreads()
      setThreads(list.items)
    } catch (error) {
      appToast.error("对话列表加载失败", errorMessage(error))
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    setLoadState("loading")
    setSending(false)
    getThread(threadId)
      .then((data) => {
        if (cancelled) return
        setDetail(data)
        setLoadState("ready")
      })
      .catch((error: unknown) => {
        if (cancelled) return
        setDetail(null)
        setLoadState(isNotFound(error) ? "not_found" : "error")
      })
    return () => {
      cancelled = true
    }
  }, [threadId])

  useEffect(() => {
    void refreshThreads()
  }, [refreshThreads])

  const groups = useMemo(() => {
    const keyword = query.trim()
    const filtered = keyword
      ? threads.filter((thread) => thread.title.includes(keyword))
      : threads
    return groupThreadsByDay(filtered).map((group) => ({
      group: group.group,
      threads: group.threads.map(toRailThreadView),
    }))
  }, [threads, query])

  const handleCreateThread = async () => {
    try {
      const created = await createThread()
      await refreshThreads()
      router.push(`/think/${created.id}`)
      appToast.success("已新建对话")
    } catch (error) {
      appToast.error("新建失败", errorMessage(error))
    }
  }

  const handleSend = async (text: string): Promise<boolean> => {
    const requestThreadId = threadId
    const tempUserId = `local-user-${Date.now()}`
    const tempAssistantId = `local-assistant-${Date.now()}`
    setSending(true)

    setDetail((current) => {
      if (!current || current.id !== requestThreadId) return current
      const now = new Date().toISOString()
      return {
        ...current,
        messages: [
          ...current.messages,
          {
            id: tempUserId,
            role: "user",
            content: text,
            created_at: now,
          },
          {
            id: tempAssistantId,
            role: "assistant",
            content: "",
            created_at: now,
          },
        ],
      }
    })

    try {
      await postThreadMessage(requestThreadId, text, {
        onMeta: (meta) => {
          if (threadIdRef.current !== requestThreadId) return
          setDetail((current) => {
            if (!current || current.id !== requestThreadId) return current
            return {
              ...current,
              title: meta.title || current.title,
              messages: current.messages.map((message) =>
                message.id === tempUserId
                  ? { ...message, id: meta.user_message_id }
                  : message
              ),
            }
          })
        },
        onToken: (token) => {
          if (threadIdRef.current !== requestThreadId) return
          setDetail((current) => {
            if (!current || current.id !== requestThreadId) return current
            return {
              ...current,
              messages: current.messages.map((message) =>
                message.id === tempAssistantId
                  ? { ...message, content: `${message.content}${token.delta}` }
                  : message
              ),
            }
          })
        },
        onDone: (done) => {
          if (threadIdRef.current !== requestThreadId) return
          setDetail((current) => {
            if (!current || current.id !== requestThreadId) return current
            return {
              ...current,
              title: done.title || current.title,
              messages: current.messages.map((message) =>
                message.id === tempAssistantId
                  ? {
                      ...message,
                      id: done.assistant_message_id,
                      content: done.content,
                    }
                  : message
              ),
            }
          })
        },
        onProposal: (proposal) => {
          appendProposal(proposal, requestThreadId)
        },
      })
      if (threadIdRef.current !== requestThreadId) return false
      void refreshThreads()
      return true
    } catch (error) {
      if (threadIdRef.current === requestThreadId) {
        setDetail((current) => {
          if (!current || current.id !== requestThreadId) return current
          return {
            ...current,
            messages: current.messages.filter(
              (message) => message.id !== tempAssistantId
            ),
          }
        })
        appToast.error("发送失败", errorMessage(error))
      }
      return false
    } finally {
      if (threadIdRef.current === requestThreadId) {
        setSending(false)
      }
    }
  }

  const savePicked = async (picked: string[]) => {
    const requestThreadId = threadId
    try {
      const summary = await patchThread(requestThreadId, { picked })
      if (threadIdRef.current !== requestThreadId) return null
      setDetail((current) =>
        current && current.id === requestThreadId
          ? { ...current, picked: summary.picked }
          : current
      )
      return summary.picked
    } catch (error) {
      if (threadIdRef.current === requestThreadId) {
        appToast.error("保存挑点失败", errorMessage(error))
      }
      return null
    }
  }

  const handleTogglePick = async (point: string) => {
    if (!detail || detail.id !== threadId) return
    const added = !detail.picked.includes(point)
    const next = added
      ? [...detail.picked, point]
      : detail.picked.filter((item) => item !== point)
    const saved = await savePicked(next)
    if (!saved) return
    appToast.info(added ? "已收进" : "已取消", `共 ${saved.length} 个点`)
  }

  const handleClearPicks = async () => {
    await savePicked([])
  }

  const handleOpenCreateNeed = () => {
    if (!detail || detail.id !== threadId) return
    if (detail.need_id) {
      appToast.info("已挂到需求", "正在打开需求工作区")
      router.push(`/make/${detail.need_id}?tab=decision`)
      return
    }
    if (detail.picked.length === 0) {
      appToast.info(
        "还没有挑点",
        "先点消息下的「＋收进」，再生成需求"
      )
      return
    }
    setNeedTitle(defaultNeedTitle(detail.title))
    setCreateOpen(true)
  }

  const handleConfirmCreateNeed = async () => {
    if (!detail || detail.id !== threadId || attaching) return
    setAttaching(true)
    try {
      const result = await attachNeed(threadId, {
        title: needTitle.trim() || undefined,
      })
      setDetail((current) =>
        current && current.id === threadId
          ? {
              ...current,
              need_id: result.thread.need_id,
              status: result.thread.status,
              title: result.thread.title || current.title,
              picked: result.thread.picked,
              updated_at: result.thread.updated_at,
            }
          : current
      )
      setCreateOpen(false)
      void refreshThreads()
      appToast.success("已生成需求", "结论草稿已写入，下一步可在工作区查看")
      router.push(`/make/${result.need_id}?tab=decision`)
    } catch (error) {
      appToast.error("生成失败", attachErrorMessage(error))
    } finally {
      setAttaching(false)
    }
  }

  const title =
    detail && detail.id === threadId && loadState === "ready"
      ? detail.title
      : "聊需求"

  return (
    <div className="mx-auto flex min-h-0 w-full max-w-[1280px] flex-1 flex-col px-6 pb-6 pt-7 lg:px-10">
      <div className="mb-4 flex shrink-0 items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="mb-1 text-[12px] text-muted-foreground">
            <Link href="/today" className="hover:text-foreground">
              首页
            </Link>
            {" / 聊需求 / "}
            <b className="font-medium text-foreground">{title}</b>
          </div>
          <h1 className="truncate text-base font-semibold tracking-tight text-foreground">
            {title}
          </h1>
          <p className="mt-1 text-xs text-muted-foreground">
            {detail?.need_id && loadState === "ready" ? (
              <>
                已挂到需求 ·{" "}
                <Link
                  href={`/make/${detail.need_id}?tab=decision`}
                  className="underline-offset-2 hover:underline"
                >
                  打开工作区
                </Link>
              </>
            ) : (
              "还没挂需求 · 聊透了再生成"
            )}
            {" · 单模型"}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Button
            type="button"
            size="sm"
            className="h-[30px] rounded-[7px] text-[12.5px]"
            onClick={handleOpenCreateNeed}
          >
            {detail?.need_id ? "打开需求" : "生成需求"}
          </Button>
        </div>
      </div>

      <div
        className={cn(
          "grid min-h-0 flex-1 grid-cols-1 items-stretch gap-3.5 overflow-hidden",
          "md:grid-cols-[240px_minmax(0,1fr)]",
          asideOpen && loadState === "ready" && "xl:grid-cols-[240px_minmax(0,1fr)_252px]"
        )}
      >
        <div className="min-h-0 h-full overflow-hidden">
          <ThreadRail
            activeId={threadId}
            groups={groups}
            query={query}
            total={threads.length}
            onQueryChange={setQuery}
            onCreate={() => void handleCreateThread()}
          />
        </div>
        <div className="min-h-0 h-full overflow-hidden">
          {loadState === "loading" ? (
            <div
              className="flex h-full min-h-0 items-center justify-center rounded-[10px] border border-border bg-background shadow-sm"
              role="status"
            >
              <p className="text-xs text-muted-foreground">加载对话中…</p>
            </div>
          ) : null}
          {loadState === "not_found" || loadState === "error" ? (
            <div className="flex h-full min-h-0 flex-col justify-center rounded-[10px] border border-border bg-background px-6 shadow-sm">
              <h2 className="text-base font-semibold">
                {loadState === "not_found" ? "对话不存在" : "对话加载失败"}
              </h2>
              <p className="mt-2 text-xs text-muted-foreground">
                {loadState === "not_found"
                  ? `找不到 ${threadId}，回列表重选一条。`
                  : "无法连接服务，请确认 API 已启动后重试。"}
              </p>
              <Button asChild className="mt-4 w-fit" size="sm">
                <Link href="/think">回到聊需求</Link>
              </Button>
            </div>
          ) : null}
          {loadState === "ready" && detail && detail.id === threadId ? (
            <ChatPanel
              thread={toChatThreadView(detail)}
              asideOpen={asideOpen}
              sending={sending}
              decisionCount={0}
              deltaBusyId={deltaBusyId}
              onToggleAside={() => setAsideOpen((open) => !open)}
              onSend={handleSend}
              onTogglePick={(point) => void handleTogglePick(point)}
              onClearPicks={() => void handleClearPicks()}
              onCreateNeed={handleOpenCreateNeed}
              onAcceptDelta={handleAcceptDelta}
              onRejectDelta={handleRejectDelta}
            />
          ) : null}
        </div>
        {asideOpen && loadState === "ready" && detail ? (
          <div className="min-h-0 h-full overflow-hidden">
            <AsidePanel
              needId={detail.need_id}
              bizLineId={detail.need_id ? null : defaultBizLineId}
              bizLineName={detail.need_id ? null : defaultBizLineName}
              selectedChunkIds={selectedChunkIds}
              onSelectedChunkIdsChange={setSelectedChunkIds}
              retrieveQuery={retrieveQuery}
              onRetrieveQueryCommit={setRetrieveQuery}
            />
          </div>
        ) : null}
      </div>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>生成需求</DialogTitle>
            <DialogDescription>
              会新建一条需求，并把当前挑点写入结论初稿。之后结论跟着需求走。
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-1">
            <Input
              value={needTitle}
              onChange={(event) => setNeedTitle(event.target.value)}
              aria-label="需求标题"
              disabled={attaching}
            />
            <div className="space-y-1.5 rounded-lg bg-muted px-3 py-2.5 text-[12px] text-muted-foreground">
              <div className="flex justify-between gap-3">
                <span>来源对话</span>
                <b className="text-foreground">{detail?.title ?? title}</b>
              </div>
              <div className="flex justify-between gap-3">
                <span>你挑中的点</span>
                <b className="text-foreground">{detail?.picked.length ?? 0} 个</b>
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setCreateOpen(false)}
              disabled={attaching}
            >
              取消
            </Button>
            <Button
              type="button"
              onClick={() => void handleConfirmCreateNeed()}
              disabled={attaching}
            >
              {attaching ? "创建中…" : "创建需求"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
