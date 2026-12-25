import { beforeEach, describe, expect, it } from "vitest"
import {
  addInboxItem,
  promoteInboxToNeed,
  tagInboxItem,
} from "./actions"
import { createMockDb, mockDb } from "./db"
import { buildSearchIndex, filterSearchIndex } from "./search"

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

describe("inbox + search mock", () => {
  it("tags inbox item and promotes to need", () => {
    tagInboxItem("in1")
    expect(mockDb.inbox.find((row) => row.id === "in1")?.tag).toBe("已打标")

    const needId = promoteInboxToNeed("in1")
    expect(mockDb.needs[0]?.id).toBe(needId)
    expect(mockDb.inbox.some((row) => row.id === "in1")).toBe(false)
  })

  it("adds inbox item and filters search hits", () => {
    addInboxItem("夜间批量导出")
    expect(mockDb.inbox[0]?.title).toBe("夜间批量导出")

    const hits = filterSearchIndex("登录")
    expect(hits.some((hit) => hit.title.includes("登录"))).toBe(true)
    expect(buildSearchIndex().length).toBeGreaterThan(8)
  })

  it("indexes pending leads under 待判断", () => {
    const hits = buildSearchIndex()
    const pending = hits.find((hit) => hit.group === "待判断")
    expect(pending).toBeDefined()
    expect(pending?.href).toBe("/needs?tab=pending")
    expect(hits.some((hit) => hit.group === "收集箱")).toBe(false)
    expect(hits.some((hit) => hit.href === "/inbox")).toBe(false)
  })
})
