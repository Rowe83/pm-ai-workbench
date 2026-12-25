import { describe, expect, it } from "vitest"
import { isDeepTab } from "./deep-tab"

describe("isDeepTab", () => {
  it("accepts existing and new tabs", () => {
    expect(isDeepTab("decision")).toBe(true)
    expect(isDeepTab("evidence")).toBe(true)
    expect(isDeepTab("progress")).toBe(true)
    expect(isDeepTab("pkg")).toBe(true)
  })

  it("rejects unknown tabs", () => {
    expect(isDeepTab(undefined)).toBe(false)
    expect(isDeepTab("chat")).toBe(false)
  })
})