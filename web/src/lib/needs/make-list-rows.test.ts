import { describe, expect, it } from "vitest"
import { createMockDb } from "../mock"
import {
  apiNeedToRow,
  mergeMakeListRows,
  mockNeedToRow,
} from "./make-list-rows"
import type { NeedApi } from "./types"

const buildApiNeed = (overrides: Partial<NeedApi> = {}): NeedApi => ({
  id: "n-1",
  name: "真实需求",
  biz_code: "app",
  biz_name: "App",
  owner_id: "u-1",
  has_decision: true,
  proto_ready: false,
  proto_final: false,
  doc_ready: false,
  pkg_ready: false,
  tracking_ready: false,
  ui_link: null,
  archived: false,
  stage: 1,
  stage_label: "出原型",
  next_action: {
    label: "生成原型",
    act: "gen_proto",
    need_id: "n-1",
    disabled: false,
  },
  source_thread_id: "t-9",
  source_thread_title: "登录聊透了",
  created_at: "2026-12-01T00:00:00Z",
  updated_at: "2026-12-02T08:00:00Z",
  ...overrides,
})

describe("apiNeedToRow", () => {
  it("maps stage label, next action and marks the row deletable", () => {
    const row = apiNeedToRow(buildApiNeed())
    expect(row).toEqual({
      id: "n-1",
      name: "真实需求",
      stageLabel: "出原型",
      nextLabel: "生成原型",
      stage: 1,
      delivered: false,
      archived: false,
      sourceTitle: "登录聊透了",
      updatedAt: "2026-12-02T08:00:00Z",
      deletable: true,
      demo: false,
    })
  })

  it("shows 已交付 when next action is disabled", () => {
    const row = apiNeedToRow(
      buildApiNeed({
        next_action: {
          label: "无",
          act: "none",
          need_id: "n-1",
          disabled: true,
        },
      })
    )
    expect(row.nextLabel).toBe("已交付")
    expect(row.delivered).toBe(true)
  })

  it("keeps stage 0 undelivered", () => {
    const row = apiNeedToRow(buildApiNeed({ stage: 0, stage_label: "聊需求" }))
    expect(row.stage).toBe(0)
    expect(row.delivered).toBe(false)
  })

  it("treats archived rows as delivered", () => {
    const row = apiNeedToRow(buildApiNeed({ archived: true }))
    expect(row.delivered).toBe(true)
    expect(row.nextLabel).toBe("已交付")
  })
})

describe("mockNeedToRow", () => {
  it("marks mock rows as demo and non-deletable", () => {
    const db = createMockDb()
    const need = db.needs[0]
    const row = mockNeedToRow(need, db)
    expect(row.id).toBe(need.id)
    expect(row.demo).toBe(true)
    expect(typeof row.stage).toBe("number")
    expect(typeof row.delivered).toBe("boolean")
    expect(row.deletable).toBe(false)
    expect(row.updatedAt).toBe(need.updated)
    expect(row.sourceTitle).toBe(
      need.chatId ? (db.threads[need.chatId]?.title ?? null) : null
    )
  })
})

describe("mergeMakeListRows", () => {
  const db = createMockDb()
  const mockRows = db.needs.map((need) => mockNeedToRow(need, db))

  it("lets the API row win when ids collide", () => {
    const collidingId = mockRows[0].id
    const merged = mergeMakeListRows(
      [buildApiNeed({ id: collidingId, name: "API 版本" })],
      mockRows,
      { includeArchived: true }
    )
    const matches = merged.filter((row) => row.id === collidingId)
    expect(matches).toHaveLength(1)
    expect(matches[0].name).toBe("API 版本")
    expect(matches[0].demo).toBe(false)
  })

  it("keeps API order and puts mock rows after", () => {
    const merged = mergeMakeListRows(
      [
        buildApiNeed({ id: "b", updated_at: "2026-12-03T00:00:00Z" }),
        buildApiNeed({ id: "a", updated_at: "2026-12-01T00:00:00Z" }),
        buildApiNeed({ id: "c", updated_at: "2026-12-02T00:00:00Z" }),
      ],
      mockRows,
      { includeArchived: true }
    )
    expect(merged.slice(0, 3).map((row) => row.id)).toEqual(["b", "a", "c"])
    expect(merged.slice(3).every((row) => row.demo)).toBe(true)
    expect(merged).toHaveLength(3 + mockRows.length)
  })

  it("hides archived rows unless includeArchived is true", () => {
    const apiItems = [
      buildApiNeed({ id: "live" }),
      buildApiNeed({ id: "old", archived: true }),
    ]
    const archivedMock = { ...mockRows[0], id: "mock-old", archived: true }
    const rows = [archivedMock, ...mockRows.slice(1)]

    const hidden = mergeMakeListRows(apiItems, rows, {
      includeArchived: false,
    })
    expect(hidden.some((row) => row.archived)).toBe(false)
    expect(hidden.map((row) => row.id)).toContain("live")
    expect(hidden.map((row) => row.id)).not.toContain("old")

    const shown = mergeMakeListRows(apiItems, rows, { includeArchived: true })
    expect(shown.map((row) => row.id)).toContain("old")
    expect(shown.map((row) => row.id)).toContain("mock-old")
  })
})
