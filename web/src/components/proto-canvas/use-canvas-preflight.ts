"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { ApiError } from "@/lib/api"
import { getProtoPreflight } from "@/lib/needs"
import {
  derivePreflightUiState,
  isPreflightFailedDetail,
  parsePreflightFailure,
  type PreflightResult,
  type ProtoDocument,
} from "@/lib/proto"
import { appToast } from "@/components/shell/app-toast"

export const useCanvasPreflight = (
  needId: string,
  apiMode: boolean,
  doc: ProtoDocument | null
) => {
  const [result, setResult] = useState<PreflightResult | null>(null)
  const [loading, setLoading] = useState(false)
  const [loadError, setLoadError] = useState(false)
  const requestSeq = useRef(0)
  const openedRef = useRef(false)
  const active = apiMode && doc !== null && doc.status !== "final"

  const refresh = useCallback(async () => {
    const seq = ++requestSeq.current
    setLoading(true)
    setLoadError(false)
    try {
      const next = await getProtoPreflight(needId)
      if (seq !== requestSeq.current) return
      setResult(next)
    } catch {
      if (seq !== requestSeq.current) return
      setResult(null)
      setLoadError(true)
    } finally {
      if (seq === requestSeq.current) setLoading(false)
    }
  }, [needId])

  useEffect(() => {
    if (!active) {
      openedRef.current = false
      setResult(null)
      setLoadError(false)
      return
    }
    if (openedRef.current) return
    openedRef.current = true
    void refresh()
  }, [active, refresh])

  const handleRefresh = useCallback(() => {
    void refresh()
  }, [refresh])

  const handleFinalizeError = useCallback(
    (error: unknown): boolean => {
      if (!(error instanceof ApiError) || error.status !== 400) return false
      const failure = parsePreflightFailure(error.detail)
      if (!failure && !isPreflightFailedDetail(error.detail)) return false
      requestSeq.current += 1
      setLoading(false)
      setLoadError(false)
      setResult(failure)
      appToast.info("存在阻断问题，请先修复")
      void refresh()
      return true
    },
    [refresh]
  )

  const { state, canFinalize } = derivePreflightUiState({
    apiMode,
    result,
    loadError,
  })

  return {
    active,
    canFinalize,
    panelProps: { state, result, loading, onRefresh: handleRefresh },
    handleFinalizeError,
    refresh,
  }
}