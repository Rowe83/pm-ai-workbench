"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { StudioConversation } from "@/components/studio/conversation"
import type { ConversationArtifacts } from "@/components/studio/conversation/types"
import { StudioArtifactPane } from "@/components/shell/studio-artifact-pane"
import { useStudioSession } from "@/lib/studio/client"
import type {
  BizLine,
  ThreadSummary,
} from "@/lib/studio/generated"
import type { ArtifactSaveInput } from "@/components/studio/artifacts/types"
import {
  CONVERSATION_SUGGESTIONS,
  createConversationService,
  getStudioClient,
} from "@/lib/studio/wiring"

// 聊需求页面装配：会话数据、近期列表、能力业务线与作品区。
// 未创建会话时使用预分配 threadId，首条命令 create=true 后替换路由。

type StudioConversationPageProps = {
  routeThreadId?: string
  initialMessageId?: string
  initialArtifactId?: string
}

export const StudioConversationPage = ({
  routeThreadId,
  initialMessageId,
  initialArtifactId,
}: StudioConversationPageProps) => {
  const router = useRouter()
  const client = getStudioClient()
  const [pendingThreadId] = useState(() => crypto.randomUUID())
  const threadId = routeThreadId ?? pendingThreadId
  const threadIdRef = useRef(threadId)
  threadIdRef.current = threadId

  const [sourceVisited, setSourceVisited] = useState(false)
  const session = useStudioSession(client, routeThreadId, sourceVisited ? undefined : initialMessageId)
  const [recentThreads, setRecentThreads] = useState<ThreadSummary[] | null>(
    null
  )
  const [recentLoading, setRecentLoading] = useState(false)
  const [bizLines, setBizLines] = useState<BizLine[] | null>(null)
  const [bizSelection, setBizSelection] = useState<{ threadId: string; code: string | null } | null>(null)
  const bizCode = bizSelection?.threadId === threadId
    ? bizSelection.code
    : session.thread?.bizCode ?? null

  const loadRecent = useCallback(async () => {
    setRecentLoading(true)
    try {
      const page = await client.threads()
      setRecentThreads(page.items)
    } catch {
      setRecentThreads([])
    } finally {
      setRecentLoading(false)
    }
  }, [client])

  useEffect(() => {
    let active = true
    client
      .capabilities()
      .then((capabilities) => {
        if (active) setBizLines(capabilities.bizLines ?? [])
      })
      .catch(() => {
        if (active) setBizLines([])
      })
    return () => {
      active = false
    }
  }, [client])

  const revision = session.thread?.revision ?? 0
  useEffect(() => {
    void loadRecent()
  }, [loadRecent, revision])

  const service = useMemo(
    () =>
      createConversationService({
        client,
        getThreadId: () => threadIdRef.current,
        reload: () => {
          setSourceVisited(true)
          session.reload()
          void loadRecent()
        },
      }),
    [client, session.reload, loadRecent]
  )

  const handleThreadCreated = useCallback(
    (createdThreadId: string) => {
      router.replace(`/think/${createdThreadId}`, { scroll: false })
    },
    [router]
  )

  const handleOpenThread = useCallback(
    (threadIdToOpen: string) => {
      router.push(`/think/${threadIdToOpen}`)
    },
    [router]
  )

  const handleNewThread = useCallback(() => {
    router.push("/think")
  }, [router])

  const handleSaveDocument = useCallback(
    async (input: ArtifactSaveInput) => {
      const needId = session.thread?.needId
      if (!needId) {
        throw Object.assign(new Error("需求尚未绑定，暂不能保存文档。"), {
          code: "NEED_NOT_BOUND",
        })
      }
      await client.saveDocument(needId, {
        ...input,
        threadId: threadIdRef.current,
      })
      session.reload()
    },
    [client, session.reload]
  )

  const artifacts = useMemo<ConversationArtifacts>(
    () => ({
      render: (slot) => (
        <StudioArtifactPane
          slot={slot}
          client={client}
          onSaveDocument={handleSaveDocument}
        />
      ),
    }),
    [client, handleSaveDocument]
  )

  const initialView = useMemo(
    () =>
      initialMessageId || initialArtifactId
        ? {
            messageId: initialMessageId ?? null,
            artifactId: initialArtifactId ?? null,
          }
        : null,
    [initialMessageId, initialArtifactId]
  )

  return (
    <StudioConversation
      threadId={threadId}
      thread={session.thread}
      jobs={session.jobs}
      loading={routeThreadId ? session.loading : false}
      error={session.error}
      onReload={() => {
        session.reload()
        void loadRecent()
      }}
      service={service}
      suggestions={
        !session.thread || (session.thread.messages?.length ?? 0) === 0
          ? CONVERSATION_SUGGESTIONS
          : []
      }
      bizLines={bizLines}
      bizCode={bizCode}
      onBizChange={(code) => setBizSelection({ threadId, code })}
      recentThreads={recentThreads}
      recentLoading={recentLoading}
      onOpenThread={handleOpenThread}
      onNewThread={handleNewThread}
      onThreadCreated={handleThreadCreated}
      initialView={initialView}
      artifacts={artifacts}
      className="h-full"
    />
  )
}
