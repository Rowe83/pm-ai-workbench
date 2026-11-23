"use client"

import { useEffect, useState } from "react"
import { fetchBizLines } from "@/lib/library"
import type { BizLine } from "@/lib/library"
import { getNeed } from "@/lib/needs"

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
  const [selectedChunkIds, setSelectedChunkIds] = useState<string[]>([])
  const [retrieveQuery, setRetrieveQuery] = useState("")

  const applyBizLine = (line: BizLine | null) => {
    setSelectedBizLineId(line?.id ?? null)
    setSelectedBizCode(line?.code ?? null)
    setSelectedBizLineName(line?.name ?? null)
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
    setSelectedChunkIds([])
    setRetrieveQuery("")
    applyBizLine(bizLines[0] ?? null)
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
