import { describe, expect, it } from "vitest"
import {
  libraryRefHref,
  libraryRefSummary,
  libraryRefsPanelState,
} from "./library-refs-view"
import type { NeedLibraryRef } from "./types"

const buildRef = (overrides: Partial<NeedLibraryRef> = {}): NeedLibraryRef => ({
  library_item_id: "item-1",
  title: "支付规范",
  biz_name: "主App",
  chunk_count: 2,
  ...overrides,
})

describe("libraryRefHref", () => {
  it("builds a /library deep link", () => {
    expect(libraryRefHref("item-1")).toBe("/library?item=item-1")
  })

  it("encodes unsafe characters", () => {
    expect(libraryRefHref("a b&c/d")).toBe("/library?item=a%20b%26c%2Fd")
  })
})

describe("libraryRefSummary", () => {
  it("joins biz name and chunk count", () => {
    expect(libraryRefSummary(buildRef())).toBe("主App · 2 段引用")
  })

  it("omits biz name when null", () => {
    expect(libraryRefSummary(buildRef({ biz_name: null }))).toBe("2 段引用")
  })
})

describe("libraryRefsPanelState", () => {
  const items = [buildRef()]

  it("prioritises loading over error and items", () => {
    expect(
      libraryRefsPanelState({ items, loading: true, error: "boom" })
    ).toBe("loading")
  })

  it("returns error when not loading", () => {
    expect(libraryRefsPanelState({ items: [], error: "boom" })).toBe("error")
  })

  it("returns empty for no items", () => {
    expect(libraryRefsPanelState({ items: [], loading: false, error: null })).toBe(
      "empty"
    )
  })

  it("returns list when items exist", () => {
    expect(libraryRefsPanelState({ items })).toBe("list")
  })
})
