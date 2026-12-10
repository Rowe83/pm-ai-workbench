import type { FrameNode, UiState } from "./types"

export type ResolvedNodeForUiState = {
  props: NonNullable<FrameNode["props"]>
  children?: FrameNode[]
}

const hasVariantChildren = (
  variant: { children?: FrameNode[] } | undefined
): variant is { children: FrameNode[] } =>
  variant !== undefined && Array.isArray(variant.children)

/** Effective props + children for canvas render at a page uiState (does not mutate node). */
export const resolveNodeForUiState = (
  node: FrameNode,
  uiState: UiState
): ResolvedNodeForUiState => {
  const baseProps = node.props ?? {}
  const override = node.stateOverrides?.[uiState]
  const props = override ? { ...baseProps, ...override } : { ...baseProps }

  const variant = node.stateVariants?.[uiState]
  const children = hasVariantChildren(variant)
    ? variant.children
    : node.children

  return children !== undefined ? { props, children } : { props }
}