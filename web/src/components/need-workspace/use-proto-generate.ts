"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { ApiError } from "@/lib/api"
import { generateProto } from "@/lib/needs"
import type { ProtoGenerateOut } from "@/lib/needs"

export type ProtoGenerateStage =
  | "planning"
  | "structure"
  | "preview"
  | "done"

export type ProtoGenerateProgress = {
  active: boolean
  stage: ProtoGenerateStage
  error: string | null
}

const STAGE_ORDER: ProtoGenerateStage[] = [
  "planning",
  "structure",
  "preview",
  "done",
]

export const PROTO_GENERATE_STAGE_LABEL: Record<ProtoGenerateStage, string> = {
  planning: "规划页面",
  structure: "生成结构",
  preview: "预览图",
  done: "完成",
}

const STAGE_TICK_MS = 1800

type UseProtoGenerateResult = {
  progress: ProtoGenerateProgress | null
  start: (
    opts?: { layoutIntent?: "h5" | "admin" }
  ) => Promise<ProtoGenerateOut | null>
  cancel: () => void
  reset: () => void
}

export const useProtoGenerate = (needId: string): UseProtoGenerateResult => {
  const [progress, setProgress] = useState<ProtoGenerateProgress | null>(null)
  const controllerRef = useRef<AbortController | null>(null)
  const stageTimerRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const clearStageTimer = () => {
    if (stageTimerRef.current) {
      clearInterval(stageTimerRef.current)
      stageTimerRef.current = null
    }
  }

  useEffect(() => {
    return () => {
      controllerRef.current?.abort()
      clearStageTimer()
    }
  }, [needId])

  const reset = useCallback(() => setProgress(null), [])

  const cancel = useCallback(() => {
    controllerRef.current?.abort()
    clearStageTimer()
    setProgress((prev) =>
      prev?.active ? { ...prev, active: false, error: null } : prev
    )
  }, [])

  const start = useCallback(
    async (opts?: { layoutIntent?: "h5" | "admin" }) => {
      if (controllerRef.current) return null
      const controller = new AbortController()
      controllerRef.current = controller
      let stageIndex = 0
      setProgress({
        active: true,
        stage: STAGE_ORDER[stageIndex],
        error: null,
      })
      stageTimerRef.current = setInterval(() => {
        if (stageIndex >= STAGE_ORDER.length - 2) return
        stageIndex += 1
        setProgress((prev) =>
          prev?.active
            ? { ...prev, stage: STAGE_ORDER[stageIndex] }
            : prev
        )
      }, STAGE_TICK_MS)

      try {
        const out = await generateProto(needId, {
          layoutIntent: opts?.layoutIntent,
          signal: controller.signal,
        })
        clearStageTimer()
        setProgress({ active: false, stage: "done", error: null })
        return out
      } catch (error) {
        clearStageTimer()
        if (controller.signal.aborted) {
          setProgress(null)
          return null
        }
        const message =
          error instanceof ApiError
            ? error.detail
            : error instanceof Error
              ? error.message
              : "生成失败"
        setProgress({ active: false, stage: "planning", error: message })
        throw error
      } finally {
        if (controllerRef.current === controller) {
          controllerRef.current = null
        }
      }
    },
    [needId]
  )

  return { progress, start, cancel, reset }
}