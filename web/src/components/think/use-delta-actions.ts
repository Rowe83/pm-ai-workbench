"use client"

import {
  useCallback,
  useEffect,
  useState,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
} from "react"
import { parseDeltaContent } from "@/components/think/thread-view"
import { appToast } from "@/components/shell/app-toast"
import { ApiError } from "@/lib/api"
import {
  acceptDeltaMessage,
  rejectDeltaMessage,
} from "@/lib/think"
import type {
  DeltaStatus,
  SseProposal,
  ThreadDetail,
} from "@/lib/think"

const errorMessage = (error: unknown): string =>
  error instanceof ApiError ? error.detail : "请稍后重试"

export const applyDeltaStatus = (
  detail: ThreadDetail,
  messageId: string,
  status: DeltaStatus
): ThreadDetail => ({
  ...detail,
  messages: detail.messages.map((message) => {
    if (message.id !== messageId || message.role !== "delta") return message
    const payload = parseDeltaContent(message.content)
    return {
      ...message,
      content: JSON.stringify({ ...payload, status }),
    }
  }),
})

export const appendDeltaProposal = (
  detail: ThreadDetail,
  proposal: SseProposal
): ThreadDetail => {
  if (detail.messages.some((message) => message.id === proposal.message_id)) {
    return detail
  }
  return {
    ...detail,
    messages: [
      ...detail.messages,
      {
        id: proposal.message_id,
        role: "delta",
        content: JSON.stringify({
          decided: proposal.decided,
          pending: proposal.pending,
          status: proposal.status,
        }),
        created_at: new Date().toISOString(),
      },
    ],
  }
}

type UseDeltaActionsArgs = {
  threadId: string
  threadIdRef: MutableRefObject<string>
  setDetail: Dispatch<SetStateAction<ThreadDetail | null>>
}

export const useDeltaActions = ({
  threadId,
  threadIdRef,
  setDetail,
}: UseDeltaActionsArgs) => {
  const [deltaBusyId, setDeltaBusyId] = useState<string | null>(null)

  useEffect(() => {
    setDeltaBusyId(null)
  }, [threadId])

  const appendProposal = useCallback(
    (proposal: SseProposal, requestThreadId: string) => {
      if (threadIdRef.current !== requestThreadId) return
      setDetail((current) => {
        if (!current || current.id !== requestThreadId) return current
        return appendDeltaProposal(current, proposal)
      })
    },
    [setDetail, threadIdRef]
  )

  const resolveDelta = useCallback(
    async (messageId: string, action: "accept" | "reject") => {
      const requestThreadId = threadId
      if (deltaBusyId) return
      setDeltaBusyId(messageId)
      try {
        if (action === "accept") {
          await acceptDeltaMessage(requestThreadId, messageId)
        } else {
          await rejectDeltaMessage(requestThreadId, messageId)
        }
        if (threadIdRef.current !== requestThreadId) return
        const status: DeltaStatus =
          action === "accept" ? "accepted" : "rejected"
        setDetail((current) => {
          if (!current || current.id !== requestThreadId) return current
          return applyDeltaStatus(current, messageId, status)
        })
        if (action === "accept") {
          appToast.success("已收进结论")
        } else {
          appToast.info("先不收", "结论未改动")
        }
      } catch (error) {
        if (threadIdRef.current === requestThreadId) {
          appToast.error(
            action === "accept" ? "收下失败" : "操作失败",
            errorMessage(error)
          )
        }
      } finally {
        if (threadIdRef.current === requestThreadId) {
          setDeltaBusyId(null)
        }
      }
    },
    [deltaBusyId, setDetail, threadId, threadIdRef]
  )

  const handleAcceptDelta = useCallback(
    (messageId: string) => {
      void resolveDelta(messageId, "accept")
    },
    [resolveDelta]
  )

  const handleRejectDelta = useCallback(
    (messageId: string) => {
      void resolveDelta(messageId, "reject")
    },
    [resolveDelta]
  )

  return {
    deltaBusyId,
    appendProposal,
    handleAcceptDelta,
    handleRejectDelta,
  }
}
