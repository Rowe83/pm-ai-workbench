import { beforeEach, describe, expect, it } from "vitest"
import {
  appendThinkMessage,
  canCreateNeedFromThread,
  createNeedFromThread,
  createSoloThread,
} from "./actions"
import { createMockDb, mockDb } from "./db"

beforeEach(() => {
  const fresh = createMockDb()
  Object.assign(mockDb, fresh)
  mockDb.needStates = fresh.needStates
  mockDb.threads = fresh.threads
  mockDb.threadOrder = fresh.threadOrder
  mockDb.needs = fresh.needs
  mockDb.decisions = fresh.decisions
})

describe("think mock actions", () => {
  it("appends user + fixed AI reply", () => {
    const before = mockDb.threads.t1.messages.length
    appendThinkMessage("t1", "再确认一下锁定策略")
    expect(mockDb.threads.t1.messages.length).toBe(before + 2)
    expect(mockDb.threads.t1.messages.at(-2)?.role).toBe("me")
    expect(mockDb.threads.t1.messages.at(-1)?.role).toBe("ai")
  })

  it("blocks need creation without decision or picks", () => {
    expect(canCreateNeedFromThread("t2")).toBe(false)
    expect(() => createNeedFromThread("t2")).toThrow("NO_DECISION")
  })

  it("creates need from thread with decision and jumps state", () => {
    const id = createNeedFromThread("t1", "登录改版（新）")
    expect(id).toMatch(/^d\d+$/)
    expect(mockDb.needs[0]?.id).toBe(id)
    expect(mockDb.threads.t1.needId).toBe(id)
    expect(mockDb.threads.t1.status).toBe("done")
    expect(mockDb.needStates[id]).toBeTruthy()
  })

  it("creates a fresh solo thread", () => {
    const id = createSoloThread()
    expect(mockDb.threads[id]?.mode).toBe("solo")
    expect(mockDb.threadOrder[0]).toBe(id)
  })
})
