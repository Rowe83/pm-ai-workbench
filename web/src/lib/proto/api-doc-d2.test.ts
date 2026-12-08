import { describe, expect, it } from "vitest"

import { normalizeApiProtoDocument, normalizeFrameNode } from "./api-doc"

describe("proto api-doc normalize D2", () => {
  it("keeps D2 node types and sanitizes props/style primitives", () => {
    const node = normalizeFrameNode({
      id: "n1",
      type: "NavBar",
      props: {
        text: "协议签署",
        variant: "navTitle",
        evil: "x",
        meta: { a: 1 },
      },
      style: {
        color: "#fff",
        background: "#000",
        evil: 1,
      },
      layout: { direction: "row", justify: "between", evil: "x" },
    })

    expect(node).toBeDefined()
    if (!node) return
    expect(node.type).toBe("NavBar")
    expect(node.props?.text).toBe("协议签署")
    expect(node.props?.variant).toBe("navTitle")
    expect(node.props?.evil).toBeUndefined()
    expect(node.props?.meta).toBeUndefined()
    expect(node.style?.color).toBe("#fff")
    expect(node.style?.background).toBe("#000")
    expect(node.style?.evil).toBeUndefined()
    expect(node.layout?.direction).toBe("row")
    expect(node.layout?.justify).toBe("between")
  })

  it("drops unknown node types", () => {
    const node = normalizeFrameNode({
      id: "n1",
      type: "UnknownType",
    })
    expect(node).toBeUndefined()
  })

  it("normalizeApiProtoDocument keeps PageShell tree", () => {
    const doc = normalizeApiProtoDocument(
      "need-1",
      "explore",
      1,
      {
        layoutIntent: "h5",
        viewport: { w: 375, h: 600 },
        pages: [
          {
            id: "p1",
            name: "登录",
            order: 0,
            tree: {
              id: "root",
              type: "PageShell",
              layout: { direction: "column" },
              children: [],
            },
          },
        ],
        elements: [],
        changes: [],
      }
    )

    expect(doc.pages[0]?.tree?.type).toBe("PageShell")
    expect(doc.pages[0]?.tree?.layout?.direction).toBe("column")
  })

  it("materializes bindElementId + elements for selectable D2 leaves", () => {
    const doc = normalizeApiProtoDocument(
      "need-1",
      "explore",
      1,
      {
        layoutIntent: "h5",
        viewport: { w: 375, h: 600 },
        pages: [
          {
            id: "p1",
            name: "登录",
            order: 0,
            tree: {
              id: "root",
              type: "PageShell",
              children: [
                {
                  id: "btn",
                  type: "Button",
                  props: { text: "登录", variant: "primary" },
                },
                {
                  id: "title",
                  type: "Text",
                  props: { text: "手机号登录", variant: "titleMd" },
                },
              ],
            },
          },
        ],
        elements: [],
        changes: [],
      }
    )

    const tree = doc.pages[0]?.tree
    expect(tree?.children?.[0]?.bindElementId).toBe("el-btn")
    expect(tree?.children?.[1]?.bindElementId).toBe("el-title")
    expect(doc.elements.map((el) => el.id).sort()).toEqual([
      "el-btn",
      "el-title",
    ])
    expect(doc.elements.find((el) => el.id === "el-btn")?.props.text).toBe(
      "登录"
    )
  })

  it("normalizes Grid columns and AgreementRow statusText", () => {
    const node = normalizeFrameNode({
      id: "g",
      type: "Grid",
      layout: {
        columns: 2,
        marginTop: "2px",
        justify: "space-between",
        align: "flex-start",
      },
      children: [
        {
          id: "a",
          type: "AgreementRow",
          props: {
            title: "合同",
            tag: "必读",
            statusText: "待阅读",
            statusTone: "primary",
          },
        },
      ],
    })
    expect(node?.layout?.columns).toBe(2)
    expect(node?.layout?.marginTop).toBe("2px")
    expect(node?.layout?.justify).toBe("between")
    expect(node?.layout?.align).toBe("start")
    expect(node?.children?.[0]?.props).toMatchObject({
      statusText: "待阅读",
      tag: "必读",
    })
  })

  it("materializes selectable bindings for KeyValueItem and CheckboxRow", () => {
    const doc = normalizeApiProtoDocument("need-1", "explore", 1, {
      layoutIntent: "h5",
      viewport: { w: 375, h: 600 },
      pages: [
        {
          id: "p0",
          name: "页",
          order: 0,
          tree: {
            id: "root",
            type: "PageShell",
            children: [
              {
                id: "kv",
                type: "KeyValueItem",
                props: { label: "类型", value: "机构" },
              },
              {
                id: "cb",
                type: "CheckboxRow",
                props: { checked: false, text: "同意" },
              },
            ],
          },
        },
      ],
      elements: [],
    })
    expect(doc.elements.some((e) => e.id.includes("kv"))).toBe(true)
    expect(doc.elements.some((e) => e.id.includes("cb"))).toBe(true)
  })
})

