import React from "react"
import { describe, expect, it, vi } from "vitest"
import { renderToStaticMarkup } from "react-dom/server"
import { UiNodeView } from "@/components/proto-canvas/ui-node-view"
import type { FrameNode } from "@/lib/proto"

const renderNode = (node: FrameNode) =>
  renderToStaticMarkup(
    <UiNodeView
      node={node}
      byId={new Map()}
      selectedElementId={null}
      emphasizeError={false}
      canvasMode="edit"
      onSelect={vi.fn()}
      renderChild={(child) => (
        <UiNodeView
          node={child}
          byId={new Map()}
          selectedElementId={null}
          emphasizeError={false}
          canvasMode="edit"
          onSelect={vi.fn()}
          renderChild={() => null}
        />
      )}
    />
  )

describe("UiNodeView", () => {
  it("renders NavBar with title text", () => {
    const html = renderNode({
      id: "nav",
      type: "NavBar",
      children: [
        {
          id: "title",
          type: "Text",
          props: { text: "协议签署", variant: "navTitle" },
        },
      ],
    })
    expect(html).toContain("data-frame-type=\"NavBar\"")
    expect(html).toContain("协议签署")
  })

  it("renders primary Button text", () => {
    const html = renderNode({
      id: "btn",
      type: "Button",
      props: { text: "登录", variant: "primary" },
    })
    expect(html).toContain("登录")
    expect(html).toContain("bg-[#5b5bea]")
  })

  it("renders ListItem title and description", () => {
    const html = renderNode({
      id: "item",
      type: "ListItem",
      props: { title: "我的任务", description: "查看待办" },
    })
    expect(html).toContain("我的任务")
    expect(html).toContain("查看待办")
  })

  it("renders Modal with title when open", () => {
    const html = renderNode({
      id: "modal",
      type: "Modal",
      props: { title: "登录说明", body: "自动开户", open: true },
    })
    expect(html).toContain("登录说明")
    expect(html).toContain("自动开户")
  })

  it("renders TabBar with active TabItem", () => {
    const html = renderNode({
      id: "tabs",
      type: "TabBar",
      children: [
        { id: "t1", type: "TabItem", props: { text: "待办", active: true } },
        { id: "t2", type: "TabItem", props: { text: "已办", active: false } },
      ],
    })
    expect(html).toContain("data-frame-type=\"TabBar\"")
    expect(html).toContain("待办")
    expect(html).toContain("已办")
    expect(html).toContain('aria-selected="true"')
  })

  it("renders NavBar back IconButton as chevron", () => {
    const html = renderNode({
      id: "back",
      type: "IconButton",
      props: { icon: "chevron-left", ariaLabel: "返回" },
    })
    expect(html).toContain('aria-label="返回"')
    expect(html).toContain("<svg")
  })
})
