import { getApiBase } from "../api"
import { parseSseBlock, splitSseChunks } from "../think/sse"
import { docErrorMessage, readDocGaps } from "./doc-gaps"
import type { DocGap } from "./types"

export { parseSseBlock }
export type { DocGap }

export type DocTokenPayload = { delta: string }
export type DocGapsPayload = { gaps: DocGap[] }
export type DocDonePayload = { messageId: string }
export type DocErrorPayload = { code: string; message: string }

export type DocStreamHandlers = {
  onToken: (delta: string) => void
  onGaps: (gaps: DocGap[]) => void
  onDone: (messageId: string) => void
  onError: (code: string, message: string) => void
}

export type StreamDocDraftOptions = {
  signal?: AbortSignal
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

const asToken = (data: unknown): DocTokenPayload | null =>
  isRecord(data) && typeof data.delta === "string"
    ? { delta: data.delta }
    : null

const asGaps = (data: unknown): DocGapsPayload | null =>
  isRecord(data) && Array.isArray(data.gaps)
    ? { gaps: readDocGaps(data.gaps) }
    : null

const asDone = (data: unknown): DocDonePayload | null =>
  isRecord(data) && typeof data.messageId === "string"
    ? { messageId: data.messageId }
    : null

const asError = (data: unknown): DocErrorPayload | null =>
  isRecord(data) && typeof data.code === "string"
    ? {
        code: data.code,
        message: typeof data.message === "string" ? data.message : data.code,
      }
    : null

/** FastAPI pre-stream errors look like `{ "detail": "PROTO_NOT_FINAL" }`. */
const readHttpErrorCode = async (response: Response): Promise<string> => {
  try {
    const data: unknown = await response.json()
    if (isRecord(data) && typeof data.detail === "string" && data.detail) {
      return data.detail
    }
  } catch {
    // body is not JSON; fall through
  }
  return "HTTP_ERROR"
}

const isAbort = (error: unknown, signal?: AbortSignal): boolean =>
  signal?.aborted === true ||
  (error instanceof Error && error.name === "AbortError")

export const streamDocDraft = async (
  needId: string,
  handlers: DocStreamHandlers,
  options: StreamDocDraftOptions = {}
): Promise<void> => {
  const { signal } = options
  const url = `${getApiBase()}/api/v1/needs/${encodeURIComponent(needId)}/doc/stream`
  let terminated = false

  const fail = (code: string, message?: string) => {
    if (terminated) return
    terminated = true
    // server-provided message wins; local copy covers transport/HTTP failures
    handlers.onError(code, message ?? docErrorMessage(code))
  }

  const handleBlock = (block: string) => {
    if (terminated) return
    const parsed = parseSseBlock(block)
    if (!parsed) return
    if (parsed.event === "token") {
      const token = asToken(parsed.data)
      if (token && token.delta) handlers.onToken(token.delta)
      return
    }
    if (parsed.event === "gaps") {
      const payload = asGaps(parsed.data)
      if (payload) handlers.onGaps(payload.gaps)
      return
    }
    if (parsed.event === "done") {
      const payload = asDone(parsed.data)
      if (!payload) return
      terminated = true
      handlers.onDone(payload.messageId)
      return
    }
    if (parsed.event === "error") {
      const payload = asError(parsed.data)
      if (payload) fail(payload.code, payload.message)
      else fail("DOC_GENERATION_FAILED")
    }
  }

  let response: Response
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { Accept: "text/event-stream" },
      signal,
    })
  } catch (error) {
    if (isAbort(error, signal)) return
    fail("NETWORK")
    return
  }

  if (!response.ok) {
    fail(await readHttpErrorCode(response))
    return
  }
  if (!response.body) {
    fail("STREAM_INCOMPLETE")
    return
  }

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ""

  try {
    while (!terminated) {
      const { value, done } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      const split = splitSseChunks(buffer)
      buffer = split.rest
      for (const block of split.blocks) handleBlock(block)
    }
    buffer += decoder.decode()
    if (buffer.trim()) handleBlock(buffer)
  } catch (error) {
    if (isAbort(error, signal)) return
    fail("NETWORK")
    return
  } finally {
    void reader.cancel().catch(() => undefined)
  }

  if (signal?.aborted) return
  fail("STREAM_INCOMPLETE")
}
