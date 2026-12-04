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
  draftVersion?: number
  protoVersion?: number
  structureWarnings: string[]
}

export type LatestDocDraftView = LatestDocDraft

/** Messages are chronological: the last `role === "doc"` entry is the current draft. */
export const pickLatestDocMessage = (
  messages: readonly DocSourceMessage[]
): LatestDocDraft | null => {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index]
    if (message.role !== "doc") continue
    const meta = readDocMessageMeta(message.meta)
    return {
      content: message.content,
      gaps: meta?.gaps ?? [],
      draftVersion: meta?.draft_version,
      protoVersion: meta?.proto_version,
      structureWarnings: meta?.structure_warnings ?? [],
    }
  }
  return null
}
