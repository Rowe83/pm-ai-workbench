import { describe, expect, it } from "vitest"
import { applyElementProps, interpretAiPatch } from "./patch"
import type { ProtoDocument } from "./types"

const sampleDoc = (): ProtoDocument => ({
  needId: "d1",
  version: 1,
  status: "explore",
  fidelity: "L2",
  viewport: { w: 375, h: 667 },
  pages: [{ id: "page-login", name: "登录页", order: 0 }],
  elements: [
    {
      id: "el-btn",
      pageId: "page-login",
      name: "登录按钮",
      role: "button",
      docClauseId: "3.4",
      props: { text: "登录", background: "#5b5bea", radius: 9 },
    },
  ],
  changes: [],
})

describe("proto patch", () => {
  it("interprets green chip", () => {
    const result = interpretAiPatch("改成绿色", "el-btn", { radius: 9 })
    expect(result?.patch.background).toBe("#25a97a")
  })

  it("records change when applying props", () => {
    const next = applyElementProps(
      sampleDoc(),
      "el-btn",
      { text: "立即登录" },
      "ai",
      "文案改为立即登录"
    )
    expect(next.elements[0]?.props.text).toBe("立即登录")
    expect(next.changes[0]?.source).toBe("ai")
  })
})
