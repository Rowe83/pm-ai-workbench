import { describe, expect, it } from "vitest"
import { normalizeApiProtoDocument } from "./api-doc"
import { NAVIGATE_MISS_TOAST, runClickActions } from "./interactions"
import type { ProtoDocument } from "./types"

const doc = (): ProtoDocument => ({
  needId: "d1",
  version: 1,
  status: "explore",
  fidelity: "L2",
  viewport: { w: 375, h: 667 },
  pages: [
    { id: "page-login", name: "登录页", order: 0 },
    { id: "page-home", name: "首页", order: 1 },
  ],
  elements: [],
  changes: [],
})

const ctx0 = {
  pageIndex: 0,
  uiState: "default" as const,
  previewToast: null as string | null,
}

describe("runClickActions", () => {
  it("navigates to matching pageId", () => {
    const patch = runClickActions(
      doc(),
      [{ kind: "navigate", pageId: "page-home" }],
      ctx0
    )
    expect(patch.pageIndex).toBe(1)
  })

  it("setUiState updates uiState", () => {
    const patch = runClickActions(
      doc(),
      [{ kind: "setUiState", uiState: "error" }],
      ctx0
    )
    expect(patch.uiState).toBe("error")
  })

  it("bad pageId toasts and keeps pageIndex", () => {
    const patch = runClickActions(
      doc(),
      [{ kind: "navigate", pageId: "missing" }],
      ctx0
    )
    expect(patch.pageIndex).toBeUndefined()
    expect(patch.previewToast).toBe(NAVIGATE_MISS_TOAST)
  })

  it("showToast sets previewToast", () => {
    const patch = runClickActions(
      doc(),
      [{ kind: "showToast", message: "你好" }],
      ctx0
    )
    expect(patch.previewToast).toBe("你好")
  })

  it("runs actions in order", () => {
    const patch = runClickActions(
      doc(),
      [
        { kind: "navigate", pageId: "page-home" },
        { kind: "showToast", message: "已跳转" },
      ],
      ctx0
    )
    expect(patch.pageIndex).toBe(1)
    expect(patch.previewToast).toBe("已跳转")
  })
})

describe("normalize interactions", () => {
  it("normalize keeps legal interactions and drops unknown kind", () => {
    const n = normalizeApiProtoDocument("n", "explore", 1, {
      needId: "n",
      version: 1,
      status: "explore",
      fidelity: "L2",
      viewport: { w: 375, h: 667 },
      pages: [{ id: "page-login", name: "登录", order: 0 }],
      elements: [
        {
          id: "el-btn",
          pageId: "page-login",
          name: "登录",
          role: "button",
          docClauseId: null,
          props: { text: "登录" },
          interactions: [
            {
              trigger: "click",
              actions: [
                { kind: "navigate", pageId: "page-home" },
                { kind: "fly", to: "mars" },
              ],
            },
          ],
        },
      ],
      changes: [],
    })
    expect(n.elements[0]?.interactions?.[0]?.actions).toEqual([
      { kind: "navigate", pageId: "page-home" },
    ])
  })
})