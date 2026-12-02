"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { streamDocDraft } from "@/lib/needs/doc-stream"
import type { DocGap } from "@/lib/needs"

export type LiveDocDraft = {
  status: "streaming" | "done" | "error"
  content: string
  gaps: DocGap[]
  errorMessage: string | null
}

type UseDocDraftStreamResult = {
  draft: LiveDocDraft | null
  /** Resolves when the stream finishes (done / error / aborted). Ignored if one is already running. */
  start: () => Promise<void>
  clear: () => void
}

const STREAMING_DRAFT: LiveDocDraft = {
  status: "streaming",
  content: "",
  gaps: [],
  errorMessage: null,
}

/**
 * Drives one live doc-draft SSE stream for a need. `onPersisted` runs after the
 * server confirms `done`; return true when the persisted message was loaded so
 * the live card can be dropped in favour of the stored one.
 */
export const useDocDraftStream = (
  needId: string,
  onPersisted: (messageId: string) => Promise<boolean>
): UseDocDraftStreamResult => {
  const [draft, setDraft] = useState<LiveDocDraft | null>(null)
  const controllerRef = useRef<AbortController | null>(null)
  const onPersistedRef = useRef(onPersisted)

  useEffect(() => {
    onPersistedRef.current = onPersisted
  }, [onPersisted])

  useEffect(() => {
    return () => {
      controllerRef.current?.abort()
      controllerRef.current = null
      setDraft(null)
    }
  }, [needId])

  const clear = useCallback(() => setDraft(null), [])

  const start = useCallback(async () => {
    if (controllerRef.current) return
    const controller = new AbortController()
    controllerRef.current = controller
    setDraft(STREAMING_DRAFT)

    let persistedMessageId: string | null = null
    const isActive = () => !controller.signal.aborted

    await streamDocDraft(
      needId,
      {
        onToken: (delta) => {
          if (!isActive()) return
          setDraft((prev) =>
            prev ? { ...prev, content: prev.content + delta } : prev
          )
        },
        onGaps: (gaps) => {
          if (!isActive()) return
          setDraft((prev) => (prev ? { ...prev, gaps } : prev))
        },
        onDone: (messageId) => {
          if (!isActive()) return
          persistedMessageId = messageId
          setDraft((prev) => (prev ? { ...prev, status: "done" } : prev))
        },
        onError: (_code, message) => {
          if (!isActive()) return
          setDraft((prev) =>
            prev
              ? { ...prev, status: "error", errorMessage: message }
              : prev
          )
        },
      },
      { signal: controller.signal }
    )

    try {
      if (persistedMessageId && isActive()) {
        const loaded = await onPersistedRef.current(persistedMessageId)
        if (loaded && isActive()) setDraft(null)
      }
    } finally {
      if (controllerRef.current === controller) controllerRef.current = null
    }
  }, [needId])

  return { draft, start, clear }
}
