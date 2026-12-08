import type { FrameNode, ProtoDocument } from "./types"

const walk = (
  node: FrameNode,
  visit: (node: FrameNode, parent: FrameNode | null) => boolean,
  parent: FrameNode | null = null
): boolean => {
  if (visit(node, parent)) return true
  for (const child of node.children ?? []) {
    if (walk(child, visit, node)) return true
  }
  return false
}

/** True when selected element is a ListItem (or bound under a List). */
export const isListElementFocus = (
  doc: ProtoDocument,
  elementId: string | null | undefined
): boolean => {
  if (!elementId) return false
  for (const page of doc.pages) {
    if (!page.tree) continue
    let hit = false
    walk(page.tree, (node, parent) => {
      if (node.bindElementId !== elementId) return false
      if (node.type === "ListItem") {
        hit = true
        return true
      }
      if (node.type === "List") {
        hit = true
        return true
      }
      if (parent?.type === "List") {
        hit = true
        return true
      }
      return false
    })
    if (hit) return true
  }
  return false
}
