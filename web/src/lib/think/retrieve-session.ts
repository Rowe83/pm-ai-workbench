import type { RetrieveHit } from "@/lib/library"

export type ThinkRetrieveSession = {
  query: string
  hits: RetrieveHit[]
  selectedChunkIds: string[]
  degraded: string | null
}

export const retrieveSessionKey = (threadId: string) =>
  `pm-ai-think-retrieve-${threadId}`

export const stripHitBodies = (hits: RetrieveHit[]): RetrieveHit[] =>
  hits.map(({ chunk_content: _omit, ...rest }) => rest)

export const loadRetrieveSession = (
  threadId: string
): ThinkRetrieveSession | null => {
  if (typeof window === "undefined") return null
  try {
    const raw = window.sessionStorage.getItem(retrieveSessionKey(threadId))
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<ThinkRetrieveSession>
    if (
      typeof parsed.query !== "string" ||
      !Array.isArray(parsed.hits) ||
      !Array.isArray(parsed.selectedChunkIds)
    ) {
      return null
    }
    return {
      query: parsed.query,
      hits: parsed.hits as RetrieveHit[],
      selectedChunkIds: parsed.selectedChunkIds.filter(
        (id): id is string => typeof id === "string"
      ),
      degraded:
        typeof parsed.degraded === "string" || parsed.degraded === null
          ? parsed.degraded
          : null,
    }
  } catch {
    return null
  }
}

export const saveRetrieveSession = (
  threadId: string,
  data: ThinkRetrieveSession
) => {
  if (typeof window === "undefined") return
  try {
    const payload: ThinkRetrieveSession = {
      query: data.query,
      hits: stripHitBodies(data.hits),
      selectedChunkIds: data.selectedChunkIds,
      degraded: data.degraded,
    }
    window.sessionStorage.setItem(
      retrieveSessionKey(threadId),
      JSON.stringify(payload)
    )
  } catch {
    // ignore quota / private mode
  }
}

export const patchRetrieveSession = (
  threadId: string,
  patch: Partial<ThinkRetrieveSession>
) => {
  const existing = loadRetrieveSession(threadId)
  saveRetrieveSession(threadId, {
    query: patch.query ?? existing?.query ?? "",
    hits: patch.hits ?? existing?.hits ?? [],
    selectedChunkIds:
      patch.selectedChunkIds ?? existing?.selectedChunkIds ?? [],
    degraded:
      patch.degraded !== undefined
        ? patch.degraded
        : (existing?.degraded ?? null),
  })
}
