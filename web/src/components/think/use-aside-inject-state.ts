"use client"

import { useEffect, useState } from "react"
import { fetchBizLines } from "@/lib/library"

export const useAsideInjectState = (threadId: string) => {
  const [defaultBizLineId, setDefaultBizLineId] = useState<string | null>(null)
  const [defaultBizLineName, setDefaultBizLineName] = useState<string | null>(
    null
  )
  const [selectedChunkIds, setSelectedChunkIds] = useState<string[]>([])
  const [retrieveQuery, setRetrieveQuery] = useState("")

  useEffect(() => {
    let cancelled = false
    void fetchBizLines()
      .then((lines) => {
        if (cancelled) return
        const first = lines[0] ?? null
        setDefaultBizLineId(first?.id ?? null)
        setDefaultBizLineName(first?.name ?? null)
      })
      .catch(() => {
        if (cancelled) return
        setDefaultBizLineId(null)
        setDefaultBizLineName(null)
      })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    setSelectedChunkIds([])
    setRetrieveQuery("")
  }, [threadId])

  return {
    defaultBizLineId,
    defaultBizLineName,
    selectedChunkIds,
    setSelectedChunkIds,
    retrieveQuery,
    setRetrieveQuery,
  }
}
