import { beforeEach, describe, expect, it } from "vitest"
import {
  acceptNeedDelta,
  appendThinkMessage,
  canCreateNeedFromThread,
  createNeedFromThread,
  createSoloThread,
  generateProtoInChat,
  needChatOf,
  sendNeedMessage,
} from "./actions"
import { createMockDb, mockDb } from "./db"
import { getNeedState } from "./stage"

beforeEach(() => {
  const fresh = createMockDb()
  Object.assign(mockDb, fresh)
  mockDb.needStates = fresh.needStates
  mockDb.threads = fresh.threads
  mockDb.threadOrder = fresh.threadOrder
  mockDb.needs = fresh.needs
  mockDb.decisions = fresh.decisions
  mockDb.inbox = fresh.inbox
  mockDb.settings = fresh.settings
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

  it("generates proto and accepts delta into decision", () => {
    generateProtoInChat("d1")
    expect(getNeedState("d1", mockDb).protoReady).toBe(true)
    expect(needChatOf("d1").version).toBeGreaterThan(0)

    sendNeedMessage("d1", "错误提示要带客服入口")
    const chat = needChatOf("d1")
    const deltaIndex = chat.msgs.findIndex(
      (msg) => "kind" in msg && msg.kind === "delta" && !msg.accepted
    )
    expect(deltaIndex).toBeGreaterThanOrEqual(0)
    const before = mockDb.decisions.t1.decided.length
    acceptNeedDelta("d1", deltaIndex)
    expect(mockDb.decisions.t1.decided.length).toBeGreaterThanOrEqual(before)
  })
})
