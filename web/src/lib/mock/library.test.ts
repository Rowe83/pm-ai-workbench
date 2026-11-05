import { beforeEach, describe, expect, it } from "vitest"
import { createMockDb, mockDb } from "./db"
import {
  filterLibraryItems,
  libraryCount,
  needLibraryItems,
} from "./library"

beforeEach(() => {
  const fresh = createMockDb()
  Object.assign(mockDb, fresh)
  mockDb.needs = fresh.needs
  mockDb.library = fresh.library
  mockDb.designSystem = fresh.designSystem
})

describe("library mock helpers", () => {
  it("projects archived needs into library items", () => {
    const needs = needLibraryItems()
    expect(needs.length).toBeGreaterThan(0)
    expect(needs.every((item) => item.kind === "need")).toBe(true)
  })

  it("filters by group type and query", () => {
    expect(libraryCount("all")).toBeGreaterThan(libraryCount("need"))
    const appItems = filterLibraryItems("app", "", "")
    expect(appItems.every((item) => item.biz === "app")).toBe(true)
    const clauses = filterLibraryItems("all", "clause", "")
    expect(clauses.every((item) => item.type === "clause")).toBe(true)
    expect(filterLibraryItems("all", "", "验证码").length).toBeGreaterThan(0)
  })
})
