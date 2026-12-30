"use client"

import { useMemo } from "react"
import { useRouter } from "next/navigation"
import { StudioNeedDetail } from "@/components/studio/tracking"
import type { ReaderArtifactsSlot } from "@/components/studio/tracking"
import { StudioArtifactPane } from "@/components/shell/studio-artifact-pane"
import {
  createDetailService,
  getStudioClient,
} from "@/lib/studio/wiring"

// 需求详情装配：组件经 service 自取详情；继续讨论经 resume
// 拿到会话位置后跳转聊需求，恢复原型与文档上下文。

type StudioNeedDetailPageProps = {
  needId: string
  threadId?: string
  messageId?: string
  artifactId?: string
}

export const StudioNeedDetailPage = ({
  needId,
  threadId,
  messageId,
  artifactId,
}: StudioNeedDetailPageProps) => {
  const router = useRouter()
  const client = getStudioClient()
  const service = useMemo(() => createDetailService(client), [client])

  const initialLocation = useMemo(
    () =>
      threadId || messageId || artifactId
        ? {
            threadId: threadId ?? null,
            messageId: messageId ?? null,
            artifactId: artifactId ?? null,
          }
        : null,
    [threadId, messageId, artifactId]
  )

  const openConversation = (location: {
    threadId: string
    messageId?: string | null
    artifactId?: string | null
  }) => {
    const params = new URLSearchParams()
    if (location.messageId) params.set("messageId", location.messageId)
    if (location.artifactId) params.set("artifactId", location.artifactId)
    const search = params.size ? `?${params}` : ""
    router.push(`/think/${location.threadId}${search}`)
  }

  const renderArtifacts = (slot: ReaderArtifactsSlot) => (
    <StudioArtifactPane slot={slot} client={client} />
  )

  return (
    <StudioNeedDetail
      needId={needId}
      initialLocation={initialLocation}
      service={service}
      onBack={() => router.push("/needs")}
      onOpenConversation={openConversation}
      renderArtifacts={renderArtifacts}
      className="h-full"
    />
  )
}
