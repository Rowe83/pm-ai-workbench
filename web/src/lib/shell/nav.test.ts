import { describe, expect, it } from "vitest"
import {
  MAIN_NAV,
  isNavActive,
  isNeedsSection,
  parseNeedsTab,
  pendingBadgeCount,
} from "./nav"

describe("zhixing shell nav", () => {
  it("lists five main items in prototype order", () => {
    expect(MAIN_NAV.map((item) => item.label)).toEqual([
      "首页",
      "聊需求",
      "业务空间",
      "我的需求",
      "知识库",
    ])
    expect(MAIN_NAV.map((item) => item.href)).toEqual([
      "/today",
      "/think",
      "/space",
      "/needs",
      "/library",
    ])
  })

  it("highlights needs for list, workspace, and canvas", () => {
    expect(isNeedsSection("/needs")).toBe(true)
    expect(isNeedsSection("/make/d1")).toBe(true)
    expect(isNeedsSection("/design/d1")).toBe(true)
    expect(isNeedsSection("/today")).toBe(false)
    expect(isNavActive("/think/t1", "/think")).toBe(true)
  })

  it("parses needs tab and badge", () => {
    expect(parseNeedsTab(undefined)).toBe("pending")
    expect(parseNeedsTab("pending")).toBe("pending")
    expect(parseNeedsTab("confirmed")).toBe("confirmed")
    expect(parseNeedsTab("other")).toBe("pending")
    expect(pendingBadgeCount(0)).toBe(0)
    expect(pendingBadgeCount(3)).toBe(3)
  })
})