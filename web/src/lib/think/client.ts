import { ApiError, getApiBase } from "@/lib/api"
import type { DecisionApi } from "@/lib/needs"
import { parseSseBlock, splitSseChunks } from "./sse"
import type {
  AttachNeedInput,
  AttachNeedResult,
  CreateThreadInput,
  DeltaItem,
  PatchThreadInput,
  PostThreadMessageHandlers,
  PostThreadMessageOptions,
  SseDone,
  SseError,
  SseMeta,
  SseProposal,
  SseToken,
  ThreadDetail,
  ThreadList,
  ThreadSummary,
} from "./types"

export const listThreads = () => apiFetchJson<ThreadList>("/api/v1/threads")

export const createThread = (input: CreateThreadInput = {}) =>
  apiFetchJson<ThreadDetail>("/api/v1/threads", {
    method: "POST",
    body: JSON.stringify(input),
  })

export const getThread = (id: string) =>
  apiFetchJson<ThreadDetail>(`/api/v1/threads/${encodeURIComponent(id)}`)

export const patchThread = (id: string, patch: PatchThreadInput) =>
  apiFetchJson<ThreadSummary>(`/api/v1/threads/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(patch),
  })

export const deleteThread = (id: string) =>
  apiFetchJson<void>(`/api/v1/threads/${encodeURIComponent(id)}`, {
    method: "DELETE",
  })

export const attachNeed = (id: string, input: AttachNeedInput = {}) =>
  apiFetchJson<AttachNeedResult>(
    `/api/v1/threads/${encodeURIComponent(id)}/attach-need`,
    {
      method: "POST",
      body: JSON.stringify(input),
    }
  )

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null

const asMeta = (data: unknown): SseMeta | null => {
  if (!isRecord(data)) return null
  if (
    typeof data.thread_id !== "string" ||
    typeof data.user_message_id !== "string" ||
    typeof data.title !== "string"
  ) {
    return null
  }
  return {
    thread_id: data.thread_id,
    user_message_id: data.user_message_id,
    title: data.title,
  }
}

const asToken = (data: unknown): SseToken | null => {
  if (!isRecord(data) || typeof data.delta !== "string") return null
  return { delta: data.delta }
}

const asDone = (data: unknown): SseDone | null => {
  if (!isRecord(data)) return null
  if (
    typeof data.assistant_message_id !== "string" ||
    typeof data.content !== "string" ||
    typeof data.title !== "string"
  ) {
    return null
  }
  return {
    assistant_message_id: data.assistant_message_id,
    content: data.content,
    title: data.title,
  }
}

const asError = (data: unknown): SseError | null => {
  if (!isRecord(data)) return null
  if (typeof data.code !== "string" || typeof data.message !== "string") {
    return null
  }
  return { code: data.code, message: data.message }
}

const asDeltaItem = (value: unknown): DeltaItem | null => {
  if (!isRecord(value) || typeof value.text !== "string") return null
  const item: DeltaItem = { text: value.text }
  if (typeof value.basis === "string") item.basis = value.basis
  return item
}

const asDeltaItems = (value: unknown): DeltaItem[] | null => {
  if (!Array.isArray(value)) return null
  const items: DeltaItem[] = []
  for (const row of value) {
    const item = asDeltaItem(row)
    if (!item) return null
    items.push(item)
  }
  return items
}

const asProposal = (data: unknown): SseProposal | null => {
  if (!isRecord(data)) return null
  if (typeof data.message_id !== "string" || data.status !== "proposed") {
    return null
  }
  const decided = asDeltaItems(data.decided)
  const pending = asDeltaItems(data.pending)
  if (!decided || !pending) return null
  return {
    message_id: data.message_id,
    decided,
    pending,
    status: "proposed",
  }
}

const parseDetail = async (response: Response): Promise<string> => {
  try {
    const data: unknown = await response.json()
    if (isRecord(data) && typeof data.detail === "string") return data.detail
    if (isRecord(data) && data.detail !== undefined) {
      return JSON.stringify(data.detail)
    }
  } catch {
    // ignore
  }
  return response.statusText || `HTTP ${response.status}`
}

const apiFetchJson = async <T>(
  path: string,
  init?: RequestInit
): Promise<T> => {
  const url = `${getApiBase()}${path.startsWith("/") ? path : `/${path}`}`
  const response = await fetch(url, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...init?.headers,
    },
  })
  if (!response.ok) {
    throw new ApiError(response.status, await parseDetail(response))
  }
  if (response.status === 204) {
    return undefined as T
  }
  return (await response.json()) as T
}

export const postThreadMessage = async (
  id: string,
  content: string,
  handlers: PostThreadMessageHandlers = {},
  options?: PostThreadMessageOptions
): Promise<SseDone> => {
  const url = `${getApiBase()}/api/v1/threads/${encodeURIComponent(id)}/messages`
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "text/event-stream",
    },
    body: JSON.stringify({
      content,
      ...(options?.chunkIds && options.chunkIds.length > 0
        ? {
            chunk_ids: options.chunkIds,
            ...(options.retrieveQuery
              ? { retrieve_query: options.retrieveQuery }
              : {}),
            ...(options.bizLineId ? { biz_line_id: options.bizLineId } : {}),
          }
        : {}),
    }),
  })

  if (!response.ok) {
    throw new ApiError(response.status, await parseDetail(response))
  }
  if (!response.body) {
    throw new ApiError(502, "EMPTY_STREAM")
  }

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ""
  const result: { done: SseDone | null; error: SseError | null } = {
    done: null,
    error: null,
  }

  const handleBlock = (block: string) => {
    const parsed = parseSseBlock(block)
    if (!parsed) return
    if (parsed.event === "meta") {
      const meta = asMeta(parsed.data)
      if (meta) handlers.onMeta?.(meta)
      return
    }
    if (parsed.event === "token") {
      const token = asToken(parsed.data)
      if (token) handlers.onToken?.(token)
      return
    }
    if (parsed.event === "done") {
      const done = asDone(parsed.data)
      if (done) {
        result.done = done
        handlers.onDone?.(done)
      }
      return
    }
    if (parsed.event === "proposal") {
      const proposal = asProposal(parsed.data)
      if (proposal) handlers.onProposal?.(proposal)
      return
    }
    if (parsed.event === "error") {
      const error = asError(parsed.data)
      if (error) {
        result.error = error
        handlers.onError?.(error)
      }
    }
  }

  while (true) {
    const { value, done } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    const split = splitSseChunks(buffer)
    buffer = split.rest
    for (const block of split.blocks) {
      handleBlock(block)
    }
  }
  buffer += decoder.decode()
  if (buffer.trim()) {
    handleBlock(buffer)
  }

  if (result.error) {
    throw new ApiError(502, result.error.message || result.error.code)
  }
  if (!result.done) {
    throw new ApiError(502, "STREAM_INCOMPLETE")
  }
  return result.done
}

export const acceptDeltaMessage = (threadId: string, messageId: string) =>
  apiFetchJson<DecisionApi>(
    `/api/v1/threads/${encodeURIComponent(threadId)}/messages/${encodeURIComponent(messageId)}/accept-delta`,
    { method: "POST", body: "{}" }
  )

export const rejectDeltaMessage = (threadId: string, messageId: string) =>
  apiFetchJson<DecisionApi>(
    `/api/v1/threads/${encodeURIComponent(threadId)}/messages/${encodeURIComponent(messageId)}/reject-delta`,
    { method: "POST", body: "{}" }
  )
