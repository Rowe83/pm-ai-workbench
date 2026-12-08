import { describe, expect, it } from "vitest"
import { applyElementProps, interpretAiPatch } from "./patch"
import type { ProtoDocument } from "./types"

const sampleDoc = (): ProtoDocument => ({
  needId: "d1",
  version: 1,
  status: "explore",
  fidelity: "L2",
  viewport: { w: 375, h: 600 },
  pages: [
    {
      id: "page-login",
      name: "登录页",
      order: 0,
      tree: {
        id: "root",
        type: "PageShell",
        children: [
          {
            id: "n-btn",
            type: "Button",
            bindElementId: "el-btn",
            props: { text: "登录", variant: "primary" },
            style: { background: "#5b5bea" },
          },
        ],
      },
    },
  ],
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

  it("syncs bound D2 tree node props when patching element", () => {
    const next = applyElementProps(
      sampleDoc(),
      "el-btn",
      { text: "立即登录", background: "#25a97a" },
      "ai",
      "主色与文案更新"
    )
    const btn = next.pages[0]?.tree?.children?.[0]
    expect(btn?.props?.text).toBe("立即登录")
    expect(btn?.style?.background).toBe("#25a97a")
  })

  it("syncs list item tag without changing left title", () => {
    const doc: ProtoDocument = {
      ...sampleDoc(),
      pages: [
        {
          id: "page-login",
          name: "登录页",
          order: 0,
          tree: {
            id: "root",
            type: "PageShell",
            children: [
              {
                id: "item",
                type: "ListItem",
                bindElementId: "el-item",
                props: {
                  text: "稳健增长2号",
                  title: "稳健增长2号",
                  tag: "未签署",
                },
              },
            ],
          },
        },
      ],
      elements: [
        {
          id: "el-item",
          pageId: "page-login",
          name: "稳健增长2号",
          role: "other",
          docClauseId: null,
          props: { text: "稳健增长2号", tag: "未签署" },
        },
      ],
    }
    const next = applyElementProps(
      doc,
      "el-item",
      { tag: "已签署" },
      "ai",
      "状态改为已签署"
    )
    const item = next.pages[0]?.tree?.children?.[0]
    expect(item?.props?.tag).toBe("已签署")
    expect(item?.props?.title).toBe("稳健增长2号")
    expect(next.elements[0]?.props.tag).toBe("已签署")
  })
})
