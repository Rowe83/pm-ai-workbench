import { describe, expect, it } from "vitest"
import { groupThreadsByDay } from "./group"
import type { ThreadSummary } from "./types"

const makeThread = (id: string, updatedAt: Date): ThreadSummary => ({
  id,
  title: id,
  mode: "solo",
  status: "open",
  need_id: null,
  picked: [],
  updated_at: updatedAt.toISOString(),
})

describe("groupThreadsByDay", () => {
  it("buckets by calendar day label", () => {
    const items: ThreadSummary[] = [
      {
        id: "a",
        title: "今天",
        mode: "solo",
        status: "open",
        need_id: null,
        picked: [],
        updated_at: new Date().toISOString(),
      },
    ]
    const groups = groupThreadsByDay(items)
    expect(groups.length).toBeGreaterThanOrEqual(1)
    expect(groups[0].threads.map((t) => t.id)).toContain("a")
  })

  it("splits 今天 / 昨天 / 更早 and sorts by updated_at desc", () => {
    const now = new Date(2026, 10, 16, 15, 0, 0)
    const items = [
      makeThread("old", new Date(2026, 10, 1, 9, 0, 0)),
      makeThread("today-early", new Date(2026, 10, 16, 8, 0, 0)),
      makeThread("yesterday", new Date(2026, 10, 15, 23, 0, 0)),
      makeThread("today-late", new Date(2026, 10, 16, 14, 0, 0)),
    ]
    const groups = groupThreadsByDay(items, now)
    expect(groups.map((g) => g.group)).toEqual(["今天", "昨天", "更早"])
    expect(groups[0].threads.map((t) => t.id)).toEqual([
      "today-late",
      "today-early",
    ])
    expect(groups[1].threads.map((t) => t.id)).toEqual(["yesterday"])
    expect(groups[2].threads.map((t) => t.id)).toEqual(["old"])
  })

  it("returns empty array for empty input", () => {
    expect(groupThreadsByDay([])).toEqual([])
  })
})
