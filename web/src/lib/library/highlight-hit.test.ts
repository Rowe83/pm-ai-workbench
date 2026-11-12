import { describe, expect, it } from "vitest"
import { findHighlightRanges, highlightHitSnippet } from "./highlight-hit"

describe("findHighlightRanges", () => {
  it("highlights 验证码 and 频控, not false bigram 码频", () => {
    const text = "验证码短信：单号码频控 10 次/日，超限返回 429 + retry_after"
    const ranges = findHighlightRanges(text, "验证码频控")
    const parts = ranges.map((range) => text.slice(range.start, range.end))
    expect(parts).toEqual(["验证码", "频控"])
    expect(parts).not.toContain("码频")
    expect(parts).not.toContain("验证")
  })
})

describe("highlightHitSnippet", () => {
  it("returns plain segment when query empty", () => {
    expect(highlightHitSnippet("色板 / 字号", "")).toEqual([
      { text: "色板 / 字号", hit: false },
    ])
  })

  it("segments 验证码频控 against SMS snippet", () => {
    const text = "验证码短信：单号码频控 10 次/日，超限返回 429 + retry_after"
    const segments = highlightHitSnippet(text, "验证码频控")
    expect(segments.filter((s) => s.hit).map((s) => s.text)).toEqual([
      "验证码",
      "频控",
    ])
    expect(segments.map((s) => s.text).join("")).toBe(text)
  })

  it("highlights latin tokens case-insensitively", () => {
    const segments = highlightHitSnippet(
      "超限返回 429 + retry_after",
      "retry_after"
    )
    expect(segments.filter((s) => s.hit).map((s) => s.text)).toEqual([
      "retry_after",
    ])
  })

  it("does not invent HTML — only text segments", () => {
    const segments = highlightHitSnippet("<b>频控</b>", "频控")
    expect(segments.some((s) => s.text.includes("<b>"))).toBe(true)
    expect(segments.filter((s) => s.hit).map((s) => s.text)).toEqual(["频控"])
  })
})
