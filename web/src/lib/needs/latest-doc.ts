import { readDocMessageMeta } from "./doc-gaps"
import type { DocGap, NeedMessageRole } from "./types"

/** Minimal message shape; NeedMessageApi satisfies it (meta stays untrusted). */
export type DocSourceMessage = {
  role: NeedMessageRole
  content: string
  meta: unknown
}

export type LatestDocDraft = {
  content: string
  gaps: DocGap[]
}

/** Messages are chronological: the last `role === "doc"` entry is the current draft. */
export const pickLatestDocMessage = (
  messages: readonly DocSourceMessage[]
): LatestDocDraft | null => {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index]
    if (message.role !== "doc") continue
    return {
      content: message.content,
      gaps: readDocMessageMeta(message.meta)?.gaps ?? [],
    }
  }
  return null
}
