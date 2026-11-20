export type ChunkIdHit = {
  chunk_id?: string | null
}

export type MessagePayload = {
  content: string
  chunk_ids?: string[]
  retrieve_query?: string
}

export const defaultSelectedIds = (hits: ChunkIdHit[]): string[] =>
  hits
    .map((hit) => hit.chunk_id)
    .filter((id): id is string => typeof id === "string" && id.length > 0)

export const toggleChunkId = (selected: string[], chunkId: string): string[] => {
  if (selected.includes(chunkId)) {
    return selected.filter((id) => id !== chunkId)
  }
  return [...selected, chunkId]
}

export const buildMessagePayload = (
  content: string,
  selectedIds: string[],
  retrieveQuery: string
): MessagePayload => {
  if (selectedIds.length === 0) {
    return { content }
  }
  const payload: MessagePayload = {
    content,
    chunk_ids: selectedIds,
  }
  const query = retrieveQuery.trim()
  if (query) {
    payload.retrieve_query = query
  }
  return payload
}
