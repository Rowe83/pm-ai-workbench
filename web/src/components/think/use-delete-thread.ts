"use client"

import { useRouter } from "next/navigation"
import type { Dispatch, MutableRefObject, SetStateAction } from "react"
import { THREAD_ATTACHED_TEXT } from "@/components/think/thread-rail-item"
import { appToast } from "@/components/shell/app-toast"
import { ApiError } from "@/lib/api"
import { threadDeleteFeedback } from "@/lib/needs"
import { deleteThread, listThreads } from "@/lib/think"
import type { ThreadSummary } from "@/lib/think"

const DELETE_THREAD_CONFIRM_TEXT =
  "删除后不可恢复，该会话及其消息将被永久删除。"

const failureDetail = (error: unknown): string =>
  error instanceof ApiError && error.detail ? error.detail : "请稍后重试"

/** Returns a rail-ready `(threadId) => void` delete handler. */
export const useDeleteThread = (
  threads: ThreadSummary[],
  setThreads: Dispatch<SetStateAction<ThreadSummary[]>>,
  threadIdRef: MutableRefObject<string>,
  refreshThreads: () => Promise<void>
) => {
  const router = useRouter()

  const handleDeleteThread = async (targetId: string) => {
    const target = threads.find((thread) => thread.id === targetId)
    if (target?.need_id) {
      appToast.info(THREAD_ATTACHED_TEXT)
      return
    }
    if (!window.confirm(DELETE_THREAD_CONFIRM_TEXT)) return
    try {
      await deleteThread(targetId)
      appToast.success("已删除会话")
    } catch (error) {
      const feedback = threadDeleteFeedback(error)
      if (feedback.kind === "error") {
        appToast.error(feedback.title, feedback.description)
        return
      }
      appToast.info(feedback.title)
      // 409: thread still exists (attached to a need) — refresh the rail only.
      if (error instanceof ApiError && error.status === 409) {
        void refreshThreads()
        return
      }
    }

    let remaining = threads.filter((thread) => thread.id !== targetId)
    try {
      const list = await listThreads()
      remaining = list.items.filter((thread) => thread.id !== targetId)
      setThreads(list.items)
    } catch (error) {
      setThreads(remaining)
      appToast.error("对话列表加载失败", failureDetail(error))
    }

    if (threadIdRef.current !== targetId) return
    router.replace(remaining.length > 0 ? `/think/${remaining[0].id}` : "/think")
  }

  return (threadId: string) => void handleDeleteThread(threadId)
}
