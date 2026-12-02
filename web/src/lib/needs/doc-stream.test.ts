import { afterEach, describe, expect, it, vi } from "vitest"
import { parseSseBlock, streamDocDraft } from "./doc-stream"
import type { DocGap, DocStreamHandlers } from "./doc-stream"

describe("parseSseBlock", () => {
  it("parses event and json data", () => {
    const parsed = parseSseBlock('event: token\ndata: {"delta":"hi"}')
    expect(parsed).toEqual({ event: "token", data: { delta: "hi" } })
  })

  it("returns null for empty block", () => {
    expect(parseSseBlock("")).toBeNull()
  })
})

const encoder = new TextEncoder()

const sseResponse = (chunks: string[], status = 200): Response => {
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(encoder.encode(chunk))
      controller.close()
    },
  })
  return new Response(stream, {
    status,
    headers: { "Content-Type": "text/event-stream" },
  })
}

const frame = (event: string, data: unknown): string =>
  `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`

type Recorder = {
  calls: string[]
  tokens: string[]
  gaps: DocGap[][]
  done: string[]
  errors: Array<[string, string]>
  handlers: DocStreamHandlers
}

const createRecorder = (): Recorder => {
  const rec: Recorder = {
    calls: [],
    tokens: [],
    gaps: [],
    done: [],
    errors: [],
    handlers: {
      onToken: (delta) => {
        rec.calls.push("token")
        rec.tokens.push(delta)
      },
      onGaps: (gaps) => {
        rec.calls.push("gaps")
        rec.gaps.push(gaps)
      },
      onDone: (messageId) => {
        rec.calls.push("done")
        rec.done.push(messageId)
      },
      onError: (code, message) => {
        rec.calls.push("error")
        rec.errors.push([code, message])
      },
    },
  }
  return rec
}

const mockFetch = (impl: () => Promise<Response>) => {
  const fn = vi.fn(impl)
  vi.stubGlobal("fetch", fn)
  return fn
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("streamDocDraft", () => {
  it("dispatches token, token, gaps, done in order", async () => {
    const gap: DocGap = {
      code: "MISSING_ACCEPTANCE",
      message: "缺验收",
      ref: null,
    }
    const fetchFn = mockFetch(async () =>
      sseResponse([
        frame("token", { delta: "# 标" }) + frame("token", { delta: "题" }),
        frame("gaps", { gaps: [gap] }),
        frame("done", { messageId: "m-1" }),
      ])
    )
    const rec = createRecorder()

    await streamDocDraft("need-1", rec.handlers)

    expect(rec.calls).toEqual(["token", "token", "gaps", "done"])
    expect(rec.tokens).toEqual(["# 标", "题"])
    expect(rec.gaps).toEqual([[gap]])
    expect(rec.done).toEqual(["m-1"])
    expect(rec.errors).toEqual([])
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit]
    expect(url.endsWith("/api/v1/needs/need-1/doc/stream")).toBe(true)
    expect(init.method).toBe("POST")
  })

  it("reassembles blocks split across chunks and multibyte characters", async () => {
    const bytes = encoder.encode(frame("token", { delta: "你好" }))
    const cut = bytes.length - 6
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(bytes.slice(0, cut))
        controller.enqueue(bytes.slice(cut))
        controller.enqueue(encoder.encode(frame("done", { messageId: "m-2" })))
        controller.close()
      },
    })
    mockFetch(async () => new Response(stream, { status: 200 }))
    const rec = createRecorder()

    await streamDocDraft("need-1", rec.handlers)

    expect(rec.tokens).toEqual(["你好"])
    expect(rec.done).toEqual(["m-2"])
  })

  it("forwards an in-stream error event", async () => {
    mockFetch(async () =>
      sseResponse([
        frame("error", { code: "DOC_GENERATION_FAILED", message: "失败" }),
      ])
    )
    const rec = createRecorder()

    await streamDocDraft("need-1", rec.handlers)

    expect(rec.errors).toEqual([["DOC_GENERATION_FAILED", "失败"]])
    expect(rec.done).toEqual([])
  })

  it("reports the server code on a non-200 response", async () => {
    mockFetch(
      async () =>
        new Response(JSON.stringify({ detail: "PROTO_NOT_FINAL" }), {
          status: 400,
          headers: { "Content-Type": "application/json" },
        })
    )
    const rec = createRecorder()

    await streamDocDraft("need-1", rec.handlers)

    expect(rec.errors).toHaveLength(1)
    expect(rec.errors[0]?.[0]).toBe("PROTO_NOT_FINAL")
    expect(rec.calls).toEqual(["error"])
  })

  it("falls back to HTTP_ERROR when the error body is not parseable", async () => {
    mockFetch(async () => new Response("boom", { status: 500 }))
    const rec = createRecorder()

    await streamDocDraft("need-1", rec.handlers)

    expect(rec.errors[0]?.[0]).toBe("HTTP_ERROR")
  })

  it("reports NETWORK when fetch rejects", async () => {
    mockFetch(async () => {
      throw new TypeError("Failed to fetch")
    })
    const rec = createRecorder()

    await streamDocDraft("need-1", rec.handlers)

    expect(rec.errors).toHaveLength(1)
    expect(rec.errors[0]?.[0]).toBe("NETWORK")
  })

  it("reports STREAM_INCOMPLETE when the stream ends without done or error", async () => {
    mockFetch(async () => sseResponse([frame("token", { delta: "x" })]))
    const rec = createRecorder()

    await streamDocDraft("need-1", rec.handlers)

    expect(rec.calls).toEqual(["token", "error"])
    expect(rec.errors[0]?.[0]).toBe("STREAM_INCOMPLETE")
  })

  it("stays silent when aborted", async () => {
    const controller = new AbortController()
    mockFetch(async () => {
      controller.abort()
      throw new DOMException("Aborted", "AbortError")
    })
    const rec = createRecorder()

    await streamDocDraft("need-1", rec.handlers, { signal: controller.signal })

    expect(rec.calls).toEqual([])
  })
})
