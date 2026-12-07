"use client"

import { useCallback, useEffect, useState } from "react"
import { appToast } from "@/components/shell/app-toast"
import { ApiError } from "@/lib/api"
import { retrieveLibrary } from "@/lib/library"
import type { RetrieveHit } from "@/lib/library"
import {
  defaultSelectedIds,
  loadRetrieveSession,
  saveRetrieveSession,
  stripHitBodies,
} from "@/lib/think"

type UseAsideRetrieveArgs = {
  threadId: string
  needId: string | null
  bizLineId: string | null
  onSelectedChunkIdsChange: (ids: string[]) => void
  onRetrieveQueryCommit: (query: string) => void
}

const errorMessage = (error: unknown): string =>
  error instanceof ApiError ? error.detail : "请稍后重试"

export const useAsideRetrieve = ({
  threadId,
  needId,
  bizLineId,
  onSelectedChunkIdsChange,
  onRetrieveQueryCommit,
}: UseAsideRetrieveArgs) => {
  const [draftQuery, setDraftQuery] = useState("")
  const [committedQuery, setCommittedQuery] = useState("")
  const [hits, setHits] = useState<RetrieveHit[]>([])
  const [degraded, setDegraded] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    const session = loadRetrieveSession(threadId)
    if (!session) {
      setDraftQuery("")
      setCommittedQuery("")
      setHits([])
      setDegraded(null)
      return
    }
    setDraftQuery(session.query)
    setCommittedQuery(session.query)
    setHits(session.hits)
    setDegraded(session.degraded)
  }, [threadId])

  const canRetrieve = Boolean(needId || bizLineId)

  const handleRetrieve = useCallback(async () => {
    const query = draftQuery.trim()
    if (!query) {
      appToast.info("请输入关键词", "提交后再检索")
      return
    }
    if (!needId && !bizLineId) {
      appToast.error("无法检索", "无可用业务线")
      return
    }

    setLoading(true)
    try {
      const response = await retrieveLibrary({
        query,
        need_id: needId,
        biz_line_id: needId ? null : bizLineId,
        top_k: 8,
        modes: ["hybrid"],
        include_public: true,
      })
      const selectedIds = defaultSelectedIds(response.hits)
      setHits(response.hits)
      setDegraded(response.degraded ?? null)
      setCommittedQuery(query)
      saveRetrieveSession(threadId, {
        query,
        hits: stripHitBodies(response.hits),
        selectedChunkIds: selectedIds,
        degraded: response.degraded ?? null,
      })
      onSelectedChunkIdsChange(selectedIds)
      onRetrieveQueryCommit(query)
    } catch (error) {
      setDegraded(null)
      appToast.error("检索失败", errorMessage(error))
    } finally {
      setLoading(false)
    }
  }, [
    bizLineId,
    draftQuery,
    needId,
    onRetrieveQueryCommit,
    onSelectedChunkIdsChange,
    threadId,
  ])

  return {
    draftQuery,
    setDraftQuery,
    committedQuery,
    hits,
    degraded,
    loading,
    canRetrieve,
    handleRetrieve,
  }
}
