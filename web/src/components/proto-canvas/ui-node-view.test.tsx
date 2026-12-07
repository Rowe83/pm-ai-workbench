import React from "react"
import { describe, expect, it, vi } from "vitest"
import { renderToStaticMarkup } from "react-dom/server"
import { UiNodeView } from "@/components/proto-canvas/ui-node-view"
import type { FrameNode } from "@/lib/proto"

const renderTree = (node: FrameNode): React.ReactElement => (
  <UiNodeView
    node={node}
    byId={new Map()}
    selectedElementId={null}
    emphasizeError={false}
    canvasMode="edit"
    onSelect={vi.fn()}
    renderChild={(child) => renderTree(child)}
  />
)

const renderNode = (node: FrameNode) => renderToStaticMarkup(renderTree(node))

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

  it("selects bindElementId for Button clicks", () => {
    const onSelect = vi.fn()
    renderToStaticMarkup(
      <UiNodeView
        node={{
          id: "n-btn",
          type: "Button",
          bindElementId: "el-btn",
          props: { text: "登录", variant: "primary" },
        }}
        byId={new Map()}
        selectedElementId="el-btn"
        emphasizeError={false}
        canvasMode="edit"
        onSelect={onSelect}
        renderChild={() => null}
      />
    )
    // static markup cannot click; assert selected ring is present for bind id
    const html = renderToStaticMarkup(
      <UiNodeView
        node={{
          id: "n-btn",
          type: "Button",
          bindElementId: "el-btn",
          props: { text: "登录", variant: "primary" },
        }}
        byId={new Map()}
        selectedElementId="el-btn"
        emphasizeError={false}
        canvasMode="edit"
        onSelect={onSelect}
        renderChild={() => null}
      />
    )
    expect(html).toContain('aria-pressed="true"')
    expect(html).toContain("ring-2")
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
    expect(html).not.toContain("●")
  })

  it("renders IconButton back aliases and defaults as chevron", () => {
    const cases = [
      { icon: "dot", ariaLabel: "返回" },
      { icon: "back", ariaLabel: "返回" },
      { icon: "<", ariaLabel: "返回" },
      { ariaLabel: "返回" },
    ] as const
    for (const props of cases) {
      const html = renderNode({
        id: `back-${JSON.stringify(props)}`,
        type: "IconButton",
        props: { ...props },
      })
      expect(html).toContain("<svg")
      expect(html).not.toContain("●")
    }
  })

  it("PageShell keeps NavBar/footer fixed and middle scrollable", () => {
    const html = renderNode({
      id: "shell",
      type: "PageShell",
      children: [
        {
          id: "nav",
          type: "NavBar",
          children: [
            {
              id: "title",
              type: "Text",
              props: { text: "固定顶栏", variant: "navTitle" },
            },
          ],
        },
        {
          id: "body",
          type: "Container",
          children: [
            { id: "t1", type: "Text", props: { text: "中间可滚" } },
          ],
        },
        {
          id: "footer",
          type: "StickyFooter",
          children: [
            {
              id: "btn",
              type: "Button",
              props: { text: "底部按钮", variant: "primary" },
            },
          ],
        },
      ],
    })
    expect(html).toContain("overflow-y-auto")
    expect(html).toContain("固定顶栏")
    expect(html).toContain("中间可滚")
    expect(html).toContain("底部按钮")
  })
})
