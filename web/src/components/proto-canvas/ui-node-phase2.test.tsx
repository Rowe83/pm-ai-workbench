import React from "react"
import { describe, expect, it, vi } from "vitest"
import { renderToStaticMarkup } from "react-dom/server"
import { BADGE_TONE_CLASS, renderPhase2Node } from "@/components/proto-canvas/ui-node-phase2"
import { UiNodeView } from "@/components/proto-canvas/ui-node-view"
import type { FrameNode } from "@/lib/proto"

const noop = () => {}

const renderPhase2Tree = (node: FrameNode): React.ReactElement => {
  const element = renderPhase2Node({
    node,
    byId: new Map(),
    selectedElementId: null,
    emphasizeError: false,
    canvasMode: "edit",
    onSelect: noop,
    renderChild: (child) =>
      renderPhase2Node({
        node: child,
        byId: new Map(),
        selectedElementId: null,
        emphasizeError: false,
        canvasMode: "edit",
        onSelect: noop,
        renderChild: () => null,
      }),
  })
  return <>{element}</>
}

describe("renderPhase2Node", () => {
  it("renders Grid KeyValue Agreement Checkbox Badge tones", () => {
    const html = renderToStaticMarkup(
      renderPhase2Tree({
        id: "g",
        type: "Grid",
        layout: { columns: 2, gap: "8px" },
        children: [
          {
            id: "kv",
            type: "KeyValueItem",
            props: { label: "类型", value: "机构", highlight: "success" },
          },
        ],
      })
    )
    expect(html).toContain("类型")
    expect(html).toContain("机构")
    expect(html).toContain("data-frame-type=\"Grid\"")
    expect(html).toContain("data-frame-type=\"KeyValueItem\"")
    expect(html).toContain("text-[#167C46]")
  })

  it("renders AgreementRow with tag and status tone", () => {
    const html = renderToStaticMarkup(
      renderPhase2Tree({
        id: "agr",
        type: "AgreementRow",
        props: {
          title: "风险揭示书",
          tag: "必读",
          statusText: "已阅读",
          statusTone: "success",
        },
      })
    )
    expect(html).toContain("风险揭示书")
    expect(html).toContain("必读")
    expect(html).toContain("已阅读")
    expect(html).toContain("text-[#167C46]")
  })

  it("renders CheckboxRow checked state", () => {
    const html = renderToStaticMarkup(
      renderPhase2Tree({
        id: "cb",
        type: "CheckboxRow",
        props: { checked: true, text: "我已阅读并同意" },
      })
    )
    expect(html).toContain("我已阅读并同意")
    expect(html).toContain("☑")
  })

  it("renders Badge with primary tone", () => {
    const html = renderToStaticMarkup(
      renderPhase2Tree({
        id: "b",
        type: "Badge",
        props: { text: "进行中", tone: "primary" },
      })
    )
    expect(html).toContain("进行中")
    expect(html).toContain(BADGE_TONE_CLASS.primary)
  })

  it("renders AlertBox with tone and icon", () => {
    const html = renderToStaticMarkup(
      renderPhase2Tree({
        id: "alert",
        type: "AlertBox",
        props: { title: "风险提示", text: "投资有风险", tone: "danger", icon: "tip" },
      })
    )
    expect(html).toContain("风险提示")
    expect(html).toContain("投资有风险")
    expect(html).toContain("data-frame-type=\"AlertBox\"")
  })

  it("returns null for non-phase2 types", () => {
    expect(
      renderPhase2Node({
        node: { id: "btn", type: "Button", props: { text: "x" } },
        byId: new Map(),
        selectedElementId: null,
        emphasizeError: false,
        canvasMode: "edit",
        onSelect: noop,
        renderChild: () => null,
      })
    ).toBeNull()
  })
})

describe("StickyFooter full-width children", () => {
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

  it("retains explicit width on non-footer Button", () => {
    const html = renderNode({
      id: "btn",
      type: "Button",
      props: { text: "窄按钮", variant: "secondary" },
      style: { width: "120px" },
    })
    expect(html).toContain('style="width:120px"')
    expect(html).not.toMatch(/<button[^>]*class="[^"]*w-full[^"]*"/)
  })

  it("wraps StickyFooter Button child with w-full", () => {
    const html = renderNode({
      id: "footer",
      type: "StickyFooter",
      children: [
        {
          id: "btn",
          type: "Button",
          props: { text: "立即认购", variant: "primary" },
        },
      ],
    })
    expect(html).toMatch(/class="[^"]*w-full[^"]*min-w-0[^"]*"/)
    expect(html).toContain("立即认购")
    expect(html).toMatch(/<button[^>]*class="[^"]*w-full[^"]*"/)
  })

  it("uses flex-1 for children when footer layout is row", () => {
    const html = renderNode({
      id: "footer",
      type: "StickyFooter",
      layout: { direction: "row", gap: "8px" },
      children: [
        {
          id: "btn1",
          type: "Button",
          props: { text: "取消", variant: "secondary" },
        },
        {
          id: "btn2",
          type: "Button",
          props: { text: "确认", variant: "primary" },
        },
      ],
    })
    expect(html).toMatch(/class="[^"]*min-w-0 flex-1[^"]*"/)
  })
})