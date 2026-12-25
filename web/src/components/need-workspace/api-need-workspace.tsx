"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { ApiError } from "@/lib/api"
import {
  getNeed,
  getNeedDecision,
  listNeedLibraryRefs,
  listNeedMessages,
  postNeedMessage,
} from "@/lib/needs"
import type {
  DecisionApi,
  DecisionItem,
  NeedApi,
  NeedLibraryRef,
  NeedMessageApi,
  NeedMessagePostBody,
} from "@/lib/needs"
import { DecisionGuidanceBanner } from "@/components/need-workspace/decision-guidance-banner"
import { ApiDocTab } from "@/components/need-workspace/api-doc-tab"
import { NeedTabPlaceholder } from "@/components/need-workspace/need-tab-placeholder"
import { ShellPage } from "@/components/shell/shell-page"
import { ApiNeedChatComposer } from "@/components/need-workspace/api-need-chat-composer"
import { ApiNeedChatStream } from "@/components/need-workspace/api-need-chat-stream"
import { LibraryRefsPanel } from "@/components/need-workspace/library-refs-panel"
import { ProtoGenerateProgress } from "@/components/need-workspace/proto-generate-progress"
import { useDocDraftStream } from "@/components/need-workspace/use-doc-draft-stream"
import { useProtoGenerate } from "@/components/need-workspace/use-proto-generate"
import { getThread } from "@/lib/think"
import { appToast } from "@/components/shell/app-toast"
import { cn } from "@/lib/utils"

type ApiNeedWorkspaceProps = {
  needId: string
  tab?: string
}

type LoadState = "loading" | "ready" | "not_found" | "error"

const MESSAGE_ID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const itemText = (item: DecisionItem | string): string => {
  if (typeof item === "string") return item
  return item.text ?? ""
}

/** Legacy attach wrote message ids into decided.text; resolve for display. */
const resolveDecidedTexts = async (
  decision: DecisionApi
): Promise<DecisionItem[]> => {
  const raw = decision.decided ?? []
  const needsResolve = raw.some((item) => MESSAGE_ID_RE.test(itemText(item)))
  if (!needsResolve || !decision.thread_id) return raw

  try {
    const thread = await getThread(decision.thread_id)
    const byId = new Map(
      thread.messages.map((message) => [message.id, message.content] as const)
    )
    return raw.map((item) => {
      const text = itemText(item)
      const content = byId.get(text)
      if (!content) return typeof item === "string" ? { text } : item
      return { text: content }
    })
  } catch {
    return raw
  }
}

export const ApiNeedWorkspace = ({ needId, tab }: ApiNeedWorkspaceProps) => {
  const [loadState, setLoadState] = useState<LoadState>("loading")
  const [need, setNeed] = useState<NeedApi | null>(null)
  const [decision, setDecision] = useState<DecisionApi | null>(null)
  const [messages, setMessages] = useState<NeedMessageApi[]>([])
  const [chatError, setChatError] = useState<string | null>(null)
  const [sending, setSending] = useState(false)
  const [libraryRefs, setLibraryRefs] = useState<NeedLibraryRef[]>([])
  const [libraryRefsError, setLibraryRefsError] = useState<string | null>(null)
  const [libraryRefsLoading, setLibraryRefsLoading] = useState(false)

  const handleDocPersisted = useCallback(async (): Promise<boolean> => {
    try {
      const { messages: latest } = await listNeedMessages(needId)
      setMessages(latest)
    } catch {
      return false
    }
    try {
      setNeed(await getNeed(needId))
    } catch {
      // status panel refreshes on next load; the draft itself is already stored
    }
    return true
  }, [needId])

  const { draft: liveDoc, start: startDocStream } = useDocDraftStream(
    needId,
    handleDocPersisted
  )

  const {
    progress: protoProgress,
    start: startProtoGenerate,
    cancel: cancelProtoGenerate,
    reset: resetProtoGenerate,
  } = useProtoGenerate(needId)

  useEffect(() => {
    let cancelled = false
    setLoadState("loading")
    setNeed(null)
    setDecision(null)
    setMessages([])
    setChatError(null)
    setSending(false)
    setLibraryRefs([])
    setLibraryRefsError(null)
    setLibraryRefsLoading(false)

    const loadLibraryRefs = async () => {
      setLibraryRefsLoading(true)
      try {
        const { items } = await listNeedLibraryRefs(needId)
        if (!cancelled) setLibraryRefs(items)
      } catch (error) {
        if (cancelled) return
        setLibraryRefs([])
        setLibraryRefsError(
          error instanceof ApiError ? error.detail : "知识库引用加载失败"
        )
      } finally {
        if (!cancelled) setLibraryRefsLoading(false)
      }
    }

    const load = async () => {
      try {
        const needData = await getNeed(needId)
        if (cancelled) return
        setNeed(needData)
        void loadLibraryRefs()
        try {
          const decisionData = await getNeedDecision(needId)
          const decided = await resolveDecidedTexts(decisionData)
          if (!cancelled) {
            setDecision({ ...decisionData, decided })
          }
        } catch (error) {
          if (
            !(error instanceof ApiError && error.status === 404) &&
            !cancelled
          ) {
            // Decision optional for display; keep need shell
            console.warn("decision load failed", error)
          }
        }
        try {
          const { messages: initial } = await listNeedMessages(needId)
          if (!cancelled) setMessages(initial)
        } catch (error) {
          if (!cancelled) {
            const msg =
              error instanceof ApiError ? error.detail : "消息加载失败"
            setChatError(msg)
          }
        }
        if (!cancelled) setLoadState("ready")
      } catch (error) {
        if (cancelled) return
        if (error instanceof ApiError && error.status === 404) {
          setLoadState("not_found")
          return
        }
        setLoadState("error")
      }
    }

    void load()
    return () => {
      cancelled = true
    }
  }, [needId])

  const handleSend = async (body: NeedMessagePostBody) => {
    setChatError(null)
    if (body.client_command === "gen_doc") {
      const hasGenDocBubble = messages.some(
        (message) =>
          message.role === "user" &&
          (message.meta?.command === "gen_doc" ||
            message.content.trim() === "出文档")
      )
      if (!hasGenDocBubble) {
        const optimistic: NeedMessageApi = {
          id: `local-gen-doc-${Date.now()}`,
          need_id: needId,
          role: "user",
          content: "出文档",
          meta: { command: "gen_doc" },
          created_at: new Date().toISOString(),
        }
        setMessages((prev) => [...prev, optimistic])
      }
      await startDocStream()
      return
    }
    if (body.client_command === "gen_proto") {
      setSending(true)
      try {
        const out = await startProtoGenerate()
        if (out === null) {
          appToast.info("已取消生成")
          return
        }
        const { messages: latest } = await listNeedMessages(needId)
        setMessages(latest)
        try {
          setNeed(await getNeed(needId))
        } catch {
          // status panel refreshes on next visit
        }
        resetProtoGenerate()
      } catch (error) {
        const msg =
          error instanceof ApiError ? error.detail : "原型生成失败，请重试"
        setChatError(msg)
        throw error
      } finally {
        setSending(false)
      }
      return
    }
    setSending(true)
    try {
      const { messages: pair } = await postNeedMessage(needId, body)
      setMessages((prev) => [...prev, ...pair])
    } catch (error) {
      const msg =
        error instanceof ApiError ? error.detail : "发送失败，请重试"
      setChatError(msg)
      throw error
    } finally {
      setSending(false)
    }
  }

  if (loadState === "loading") {
    return (
      <div className="w-full min-w-0 flex-1 px-6 py-10 lg:px-10" role="status">
        <p className="text-xs text-muted-foreground">加载需求中…</p>
      </div>
    )
  }

  if (loadState === "not_found" || loadState === "error" || !need) {
    return (
      <div className="w-full min-w-0 flex-1 px-6 py-10 lg:px-10">
        <h1 className="text-base font-semibold">
          {loadState === "not_found" ? "需求不存在" : "需求加载失败"}
        </h1>
        <p className="mt-2 text-xs text-muted-foreground">
          {loadState === "not_found"
            ? `找不到 ${needId}，请回我的需求重选。`
            : "无法连接服务，请确认 API 已启动后重试。"}
        </p>
        <Button asChild className="mt-4" size="sm">
          <Link href="/needs?tab=confirmed">回我的需求</Link>
        </Button>
      </div>
    )
  }

  if (tab === "doc") {
    return <ApiDocTab need={need} messages={messages} />
  }

  if (tab === "evidence" || tab === "progress") {
    return (
      <ShellPage>
        <div className="mb-4 text-[12px] text-muted-foreground">
          <Link href="/today">首页</Link>
          {" / "}
          <Link href="/needs?tab=confirmed">我的需求</Link>
          {" / "}
          <b className="text-foreground">{need.name}</b>
        </div>
        <NeedTabPlaceholder
          needId={need.id}
          title={tab === "evidence" ? "依据" : "进展"}
        />
      </ShellPage>
    )
  }

  const decided = decision?.decided ?? []
  const thinkHref = decision?.thread_id
    ? `/think/${decision.thread_id}`
    : need.source_thread_id
      ? `/think/${need.source_thread_id}`
      : null

  return (
    <div className="flex min-h-0 w-full min-w-0 flex-1 flex-col px-6 pb-6 pt-7 lg:px-10">
      {!need.has_decision ? (
        <DecisionGuidanceBanner needId={needId} thinkHref={thinkHref} />
      ) : null}
      <div className="mb-4 flex shrink-0 items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="mb-1 text-[12px] text-muted-foreground">
            <Link href="/today" className="hover:text-foreground">
              首页
            </Link>
            {" / "}
            <Link href="/needs?tab=confirmed" className="hover:text-foreground">
              我的需求
            </Link>
            {" / "}
            <b className="text-foreground">{need.name}</b>
          </div>
          <h1 className="flex flex-wrap items-center gap-2 text-base font-semibold">
            {need.name}
            <span className="rounded bg-muted px-1.5 text-[10.5px] font-medium text-muted-foreground">
              {need.stage_label}
            </span>
          </h1>
          <p className="mt-1 text-xs text-muted-foreground">
            下一步：{need.next_action.label}
            {thinkHref ? (
              <>
                {" · "}
                <Link
                  href={thinkHref}
                  className="underline-offset-2 hover:underline"
                >
                  回聊需求
                </Link>
              </>
            ) : null}
          </p>
        </div>
      </div>

      <div
        className={cn(
          "grid min-h-0 flex-1 grid-cols-1 gap-3.5",
          "lg:grid-cols-[minmax(0,1fr)_280px]"
        )}
      >
        <div className="flex min-h-0 min-w-0 flex-col gap-3">
          {decided.length > 0 ? (
            <section
              className="shrink-0 rounded-[10px] border border-border bg-background px-4 py-3 shadow-sm"
              aria-label="结论摘要"
            >
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="text-[12.5px] font-semibold text-foreground">
                  {decision?.title ?? "结论"}
                </h2>
                <span className="text-[11px] text-muted-foreground">
                  {decided.length} 条已定
                </span>
              </div>
              <ul className="mt-2 flex max-h-24 flex-col gap-1 overflow-auto">
                {decided.map((item, index) => {
                  const text = itemText(item)
                  return (
                    <li
                      key={`${text}-${index}`}
                      className="line-clamp-1 text-[12px] text-muted-foreground"
                    >
                      · {text || `条目 ${index + 1}`}
                    </li>
                  )
                })}
              </ul>
            </section>
          ) : null}

          <section
            className="flex min-h-[480px] min-w-0 flex-1 flex-col overflow-hidden rounded-[10px] border border-border bg-background shadow-sm"
            aria-label="需求会话"
          >
            {chatError ? (
              <p
                className="shrink-0 border-b border-destructive/20 bg-destructive/5 px-4 py-2 text-[12px] text-destructive"
                role="alert"
              >
                {chatError}
              </p>
            ) : null}
            {protoProgress ? (
              <ProtoGenerateProgress
                progress={protoProgress}
                onCancel={cancelProtoGenerate}
              />
            ) : null}
            <ApiNeedChatStream
              needId={needId}
              messages={messages}
              liveDoc={liveDoc}
              onRetryDoc={() => void startDocStream()}
            />
            <ApiNeedChatComposer
              disabled={sending || (protoProgress?.active ?? false)}
              onSend={handleSend}
            />
          </section>
        </div>

        <aside
          className="min-w-0 rounded-[10px] border border-border bg-background p-4 shadow-sm lg:min-w-[280px]"
          aria-label="需求状态"
        >
          <h2 className="text-[13px] font-semibold">状态</h2>
          <dl className="mt-3 space-y-2 text-[12px] text-muted-foreground">
            <div className="flex justify-between gap-2">
              <dt>阶段</dt>
              <dd className="text-foreground">{need.stage_label}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt>有结论</dt>
              <dd className="text-foreground">
                {need.has_decision ? "是" : "否"}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt>业务线</dt>
              <dd className="text-foreground">
                {need.biz_name ?? need.biz_code ?? "未指定"}
              </dd>
            </div>
          </dl>
          <LibraryRefsPanel
            items={libraryRefs}
            loading={libraryRefsLoading}
            error={libraryRefsError}
          />
          <Button asChild variant="outline" size="sm" className="mt-4 w-full">
            <Link href="/needs?tab=confirmed">回我的需求</Link>
          </Button>
        </aside>
      </div>
    </div>
  )
}
