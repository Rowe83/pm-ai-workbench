import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { RetrieveHit } from "@/lib/library"
import {
  loadRetrieveSession,
  retrieveSessionKey,
  saveRetrieveSession,
  stripHitBodies,
} from "./retrieve-session"

const makeHit = (overrides: Partial<RetrieveHit> = {}): RetrieveHit => ({
  id: "doc-1",
  title: "验证码",
  snippet: "短信验证码",
  level: "L1",
  biz_line_id: "biz-1",
  scope: "biz",
  type: "doc",
  chunk_id: "chunk-1",
  chunk_content: "full body should not persist",
  ...overrides,
})

describe("retrieve-session", () => {
  const store = new Map<string, string>()

  beforeEach(() => {
    store.clear()
    const sessionStorageMock: Storage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value)
      },
      removeItem: (key: string) => {
        store.delete(key)
      },
      clear: () => {
        store.clear()
      },
      key: () => null,
      length: 0,
    }
    vi.stubGlobal("window", { sessionStorage: sessionStorageMock })
    vi.stubGlobal("sessionStorage", sessionStorageMock)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it("uses the locked key prefix", () => {
    expect(retrieveSessionKey("t-1")).toBe("pm-ai-think-retrieve-t-1")
  })

  it("strips chunk_content from hits", () => {
    const stripped = stripHitBodies([
      makeHit({ chunk_id: "a", chunk_content: "secret-a" }),
      makeHit({
        id: "doc-2",
        chunk_id: "b",
        chunk_content: "secret-b",
        title: "其他",
      }),
    ])
    expect(stripped.every((hit) => !("chunk_content" in hit))).toBe(true)
    expect(stripped.map((hit) => hit.chunk_id)).toEqual(["a", "b"])
  })

  it("round-trips session data and strips bodies on save", () => {
    const hits = [makeHit()]
    saveRetrieveSession("thread-a", {
      query: "验证码",
      hits,
      selectedChunkIds: ["chunk-1"],
      degraded: "embed",
    })

    const raw = store.get(retrieveSessionKey("thread-a"))
    expect(raw).toBeTruthy()
    expect(raw).not.toContain("full body should not persist")
    expect(raw).not.toContain("chunk_content")

    const loaded = loadRetrieveSession("thread-a")
    expect(loaded).toEqual({
      query: "验证码",
      hits: stripHitBodies(hits),
      selectedChunkIds: ["chunk-1"],
      degraded: "embed",
    })
  })

  it("returns null when missing or invalid", () => {
    expect(loadRetrieveSession("missing")).toBeNull()
    store.set(retrieveSessionKey("bad"), "{not-json")
    expect(loadRetrieveSession("bad")).toBeNull()
  })

  it("swallows quota errors on save", () => {
    const quotaStorage: Storage = {
      getItem: () => null,
      setItem: () => {
        throw new DOMException("QuotaExceededError")
      },
      removeItem: () => undefined,
      clear: () => undefined,
      key: () => null,
      length: 0,
    }
    vi.stubGlobal("window", { sessionStorage: quotaStorage })
    vi.stubGlobal("sessionStorage", quotaStorage)
    expect(() =>
      saveRetrieveSession("thread-b", {
        query: "q",
        hits: [makeHit()],
        selectedChunkIds: [],
        degraded: null,
      })
    ).not.toThrow()
  })
})
