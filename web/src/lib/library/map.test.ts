import { describe, expect, it } from "vitest"
import {
  countByType,
  filterByTypeAndQuery,
  mapLibraryItem,
  mapRetrieveHit,
} from "./map"
import type { LibraryApiItem } from "./types"

const sampleItem = (overrides: Partial<LibraryApiItem> = {}): LibraryApiItem => ({
  id: "11111111-1111-1111-1111-111111111111",
  kind: "item",
  need_id: null,
  biz_line_id: null,
  biz_code: "main_app",
  biz_name: "华彩人生APP",
  scope: "biz",
  public_space: null,
  type: "clause",
  title: "支付流程 PRD v4",
  source_kind: "feishu",
  source_uri: null,
  level: "L2",
  status: "published",
  snippet: "退款需二次确认",
  stale: true,
  stale_note: "源已更新",
  ref_count: 3,
  created_at: "2026-11-01T00:00:00Z",
  updated_at: "2026-11-01T12:00:00Z",
  archived_at: null,
  ...overrides,
})

describe("library map", () => {
  it("maps API item fields for cards", () => {
    const view = mapLibraryItem(sampleItem())
    expect(view.kind).toBe("item")
    expect(view.biz).toBe("main_app")
    expect(view.src).toBe("飞书")
    expect(view.refs).toBe(3)
    expect(view.stale).toBe(true)
    expect(view.staleNote).toBe("源已更新")
  })

  it("maps archived need projections", () => {
    const view = mapLibraryItem(
      sampleItem({
        id: "need:d0",
        kind: "need",
        need_id: "d0",
        type: "decision",
        source_kind: "system",
        archived_at: "2025-09-18",
        source_uri: "/make/d0",
      })
    )
    expect(view.kind).toBe("need")
    expect(view.needId).toBe("d0")
    expect(view.time).toBe("2025-09-18")
    expect(view.sourceUri).toBe("/make/d0")
  })

  it("maps retrieve hit chunk into hitSnippet", () => {
    const view = mapRetrieveHit({
      id: "22222222-2222-2222-2222-222222222222",
      title: "短信服务商接口文档",
      snippet: "单号码频控摘要",
      level: "L1",
      biz_line_id: "33333333-3333-3333-3333-333333333333",
      scope: "biz",
      type: "clause",
      chunk_content: "单号码频控 10 次/日",
    })
    expect(view.hitSnippet).toContain("频控")
    expect(view.title).toBe("短信服务商接口文档")
  })

  it("filters by type and query", () => {
    const rows = [
      mapLibraryItem(sampleItem()),
      mapLibraryItem(
        sampleItem({
          id: "2",
          type: "metric",
          title: "转化漏斗",
          snippet: "完成率",
          stale: false,
          stale_note: null,
        })
      ),
    ]
    expect(countByType(rows, "clause")).toBe(1)
    expect(filterByTypeAndQuery(rows, "metric", "").map((r) => r.type)).toEqual([
      "metric",
    ])
    expect(filterByTypeAndQuery(rows, "", "退款")).toHaveLength(1)
  })
})
