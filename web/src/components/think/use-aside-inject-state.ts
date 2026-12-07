"use client"

import { useEffect, useState } from "react"
import { fetchBizLines } from "@/lib/library"
import type { BizLine } from "@/lib/library"
import { getNeed } from "@/lib/needs"
import { loadRetrieveSession, patchRetrieveSession } from "@/lib/think"

const LAST_BIZ_CODE_KEY = "pm-ai-last-biz-code"

const readLastBizCode = (): string | null => {
  if (typeof window === "undefined") return null
  try {
    return window.localStorage.getItem(LAST_BIZ_CODE_KEY)
  } catch {
    return null
  }
}

const writeLastBizCode = (code: string | null) => {
  if (typeof window === "undefined" || !code) return
  try {
    window.localStorage.setItem(LAST_BIZ_CODE_KEY, code)
  } catch {
    // ignore quota / private mode
  }
}

export const useAsideInjectState = (
  threadId: string,
  needId: string | null
) => {
  const [bizLines, setBizLines] = useState<BizLine[]>([])
  const [selectedBizLineId, setSelectedBizLineId] = useState<string | null>(null)
  const [selectedBizCode, setSelectedBizCode] = useState<string | null>(null)
  const [selectedBizLineName, setSelectedBizLineName] = useState<string | null>(
    null
  )
  const [attachedBizLineName, setAttachedBizLineName] = useState<string | null>(
    null
  )
  const [selectedChunkIds, setSelectedChunkIdsState] = useState<string[]>([])
  const [retrieveQuery, setRetrieveQuery] = useState("")

  const applyBizLine = (
    line: BizLine | null,
    options: { persist?: boolean } = {}
  ) => {
    const persist = options.persist ?? true
    setSelectedBizLineId(line?.id ?? null)
    setSelectedBizCode(line?.code ?? null)
    setSelectedBizLineName(line?.name ?? null)
    if (persist && line?.code) writeLastBizCode(line.code)
  }

  const setSelectedChunkIds = (ids: string[]) => {
    setSelectedChunkIdsState(ids)
    patchRetrieveSession(threadId, { selectedChunkIds: ids })
  }

  useEffect(() => {
    let cancelled = false
    void fetchBizLines()
      .then((lines) => {
        if (cancelled) return
        setBizLines(lines)
      })
      .catch(() => {
        if (cancelled) return
        setBizLines([])
      })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    const session = loadRetrieveSession(threadId)
    setSelectedChunkIdsState(session?.selectedChunkIds ?? [])
    setRetrieveQuery(session?.query ?? "")
  }, [threadId])

  useEffect(() => {
    if (bizLines.length === 0) {
      applyBizLine(null, { persist: false })
      return
    }
    const last = readLastBizCode()
    const preferred =
      bizLines.find((line) => line.code === last) ?? bizLines[0] ?? null
    applyBizLine(preferred, { persist: false })
  }, [threadId, bizLines])

  useEffect(() => {
    if (!needId) {
      setAttachedBizLineName(null)
      return
    }
    let cancelled = false
    void getNeed(needId)
      .then((need) => {
        if (cancelled) return
        setAttachedBizLineName(need.biz_name ?? need.biz_code)
      })
      .catch(() => {
        if (cancelled) return
        setAttachedBizLineName(null)
      })
    return () => {
      cancelled = true
    }
  }, [needId])

  const handleSelectBizCode = (code: string) => {
    const line = bizLines.find((row) => row.code === code) ?? null
    applyBizLine(line)
  }

  return {
    bizLines,
    selectedBizLineId,
    selectedBizCode,
    selectedBizLineName,
    displayBizLineName: needId ? attachedBizLineName : selectedBizLineName,
    handleSelectBizCode,
    selectedChunkIds,
    setSelectedChunkIds,
    retrieveQuery,
    setRetrieveQuery,
  }
}
