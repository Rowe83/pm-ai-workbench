"use client"

import { useCallback, useState } from "react"
import { appToast } from "@/components/shell/app-toast"
import { ApiError } from "@/lib/api"
import { retrieveLibrary } from "@/lib/library"
import type { RetrieveHit } from "@/lib/library"
import { defaultSelectedIds } from "@/lib/think"

type UseAsideRetrieveArgs = {
  needId: string | null
  bizLineId: string | null
  onSelectedChunkIdsChange: (ids: string[]) => void
  onRetrieveQueryCommit: (query: string) => void
}

const errorMessage = (error: unknown): string =>
  error instanceof ApiError ? error.detail : "请稍后重试"

export const useAsideRetrieve = ({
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
      setHits(response.hits)
      setDegraded(response.degraded ?? null)
      setCommittedQuery(query)
      onSelectedChunkIdsChange(defaultSelectedIds(response.hits))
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
