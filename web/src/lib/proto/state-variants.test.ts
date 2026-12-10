import { describe, expect, it } from "vitest"

import { normalizeFrameNode } from "./api-doc"
import { resolveNodeForUiState } from "./state-variants"
import type { FrameNode } from "./types"

describe("resolveNodeForUiState", () => {
  const nodeWithVariants: FrameNode = {
    id: "box",
    type: "Container",
    children: [{ id: "row", type: "AgreementRow", props: { title: "A" } }],
    stateVariants: {
      loading: {
        children: [{ id: "sk", type: "Skeleton", props: { height: "52px" } }],
      },
    },
  }

  it("uses variant children for loading", () => {
    const resolved = resolveNodeForUiState(nodeWithVariants, "loading")
    expect(resolved.children?.[0]?.type).toBe("Skeleton")
  })

  it("uses default children when uiState has no variant", () => {
    const resolved = resolveNodeForUiState(nodeWithVariants, "default")
    expect(resolved.children?.[0]?.type).toBe("AgreementRow")
  })

  const textWithOverrides: FrameNode = {
    id: "t",
    type: "Text",
    props: { text: "0/3 必读" },
    stateOverrides: {
      empty: { text: "暂无待签协议" },
    },
  }

  it("merges stateOverrides into props", () => {
    const resolved = resolveNodeForUiState(textWithOverrides, "empty")
    expect(resolved.props.text).toBe("暂无待签协议")
  })

  it("keeps base props when override uiState missing", () => {
    const resolved = resolveNodeForUiState(textWithOverrides, "default")
    expect(resolved.props.text).toBe("0/3 必读")
  })

  it("uses empty variant children array instead of default children", () => {
    const node: FrameNode = {
      id: "c",
      type: "Container",
      children: [{ id: "x", type: "Text", props: { text: "x" } }],
      stateVariants: { empty: { children: [] } },
    }
    const resolved = resolveNodeForUiState(node, "empty")
    expect(resolved.children).toEqual([])
  })
})

describe("normalizeFrameNode stateVariants / stateOverrides", () => {
  it("keeps Skeleton and StateBanner with variants", () => {
    const node = normalizeFrameNode({
      id: "box",
      type: "Container",
      children: [{ id: "d", type: "AgreementRow", props: { title: "X" } }],
      stateVariants: {
        loading: {
          children: [
            { id: "sk", type: "Skeleton", props: { height: "52px", evil: 1 } },
          ],
        },
        empty: {
          children: [
            {
              id: "sb",
              type: "StateBanner",
              props: {
                title: "暂无",
                description: "desc",
                retryAction: "retry:load",
              },
            },
          ],
        },
        bogus: {
          children: [{ id: "x", type: "Text", props: { text: "x" } }],
        },
      },
      stateOverrides: {
        default: { text: "n/a" },
        error: { text: "出错" },
        bad: { text: "drop" },
      },
    })

    expect(node?.type).toBe("Container")
    expect(node?.stateVariants?.loading?.children?.[0]?.type).toBe("Skeleton")
    expect(node?.stateVariants?.loading?.children?.[0]?.props?.height).toBe(
      "52px"
    )
    expect(node?.stateVariants?.empty?.children?.[0]?.type).toBe("StateBanner")
    expect(node?.stateVariants).not.toHaveProperty("bogus")
    expect(node?.stateOverrides?.error?.text).toBe("出错")
    expect(node?.stateOverrides).not.toHaveProperty("bad")
  })

  it("accepts Skeleton and StateBanner as top-level types", () => {
    const sk = normalizeFrameNode({
      id: "s",
      type: "Skeleton",
      props: { height: "40px", width: "100%", radius: "8px" },
    })
    const sb = normalizeFrameNode({
      id: "b",
      type: "StateBanner",
      props: { title: "空", retryAction: "retry:x" },
    })
    expect(sk?.type).toBe("Skeleton")
    expect(sb?.type).toBe("StateBanner")
    expect(sb?.props?.retryAction).toBe("retry:x")
  })
})