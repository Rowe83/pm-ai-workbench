import { describe, expect, it } from "vitest"
import {
  initialSearchQueryState,
  searchQueryReducer,
  shouldUseRetrieve,
} from "./search-query"

describe("searchQueryReducer", () => {
  it("setDraft does not change committed", () => {
    const s0 = initialSearchQueryState
    const s1 = searchQueryReducer(s0, { type: "setDraft", value: "验" })
    expect(s1.draft).toBe("验")
    expect(s1.committed).toBe("")
  })

  it("submit trims draft into committed", () => {
    const s = searchQueryReducer(
      { draft: " 验证码 ", committed: "" },
      { type: "submit" }
    )
    expect(s.committed).toBe("验证码")
    expect(s.draft).toBe(" 验证码 ")
  })

  it("submit empty draft clears committed (browse)", () => {
    const s = searchQueryReducer(
      { draft: "  ", committed: "旧词" },
      { type: "submit" }
    )
    expect(s.committed).toBe("")
  })

  it("reset clears both", () => {
    const s = searchQueryReducer(
      { draft: "a", committed: "b" },
      { type: "reset" }
    )
    expect(s).toEqual({ draft: "", committed: "" })
  })
})

describe("shouldUseRetrieve", () => {
  it("false when empty or need/design", () => {
    expect(shouldUseRetrieve("", { isDesign: false, isNeed: false })).toBe(
      false
    )
    expect(shouldUseRetrieve("q", { isDesign: true, isNeed: false })).toBe(
      false
    )
    expect(shouldUseRetrieve("q", { isDesign: false, isNeed: true })).toBe(
      false
    )
  })
  it("true for biz search with committed query", () => {
    expect(
      shouldUseRetrieve("验证码", { isDesign: false, isNeed: false })
    ).toBe(true)
  })
})
