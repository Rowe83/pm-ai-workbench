export type ProtoStatus = "explore" | "final"
export type ProtoFidelity = "L1" | "L2" | "L3"
export type UiState = "default" | "empty" | "error" | "loading"
export type RightTab = "source" | "map" | "prop"
export type LayoutIntent = "h5" | "admin"
export type CanvasMode = "edit" | "preview"

export type ProtoAction =
  | { kind: "navigate"; pageId: string }
  | { kind: "setUiState"; uiState: UiState }
  | { kind: "showToast"; message: string }

export type ProtoInteraction = {
  trigger: "click"
  actions: ProtoAction[]
}

export type FrameNodeType =
  | "stack"
  | "header"
  | "sidebar"
  | "main"
  | "section"
  | "footer"
  | "title"
  | "subtitle"
  | "field"
  | "input"
  | "button"
  | "tip"
  | "text"
  | "spacer"
  // D2 UI component nodes (Phase 1)
  | "PageShell"
  | "Container"
  | "NavBar"
  | "IconButton"
  | "Text"
  | "TextLink"
  | "Button"
  | "Card"
  | "List"
  | "ListItem"
  | "Modal"
  | "StickyFooter"
  | "Badge"
  | "AlertBox"
  | "TabBar"
  | "TabItem"
  // D2 UI component nodes (Phase 2)
  | "Grid"
  | "KeyValueItem"
  | "AgreementRow"
  | "CheckboxRow"
  // D2 UI component nodes (Phase 3)
  | "Skeleton"
  | "StateBanner"

export type FrameStateVariant = {
  children: FrameNode[]
}

export type FrameLayout = {
  direction?: "row" | "column"
  gap?: number | string
  padding?: string
  margin?: string
  flex?: number | string
  justify?: "start" | "center" | "end" | "between" | "around"
  align?: "start" | "center" | "end" | "stretch" | "between"
  columns?: 2 | 3 | 4 | number
  marginTop?: string
}

export type FrameNode = {
  id: string
  type: FrameNodeType
  children?: FrameNode[]
  bindElementId?: string
  layout?: FrameLayout
  // D2 UI node props/style. Values are primitives only (validated server-side).
  props?: Record<string, string | number | boolean>
  style?: Record<string, string | number>
  /** Replace subtree per page uiState when children is set (including []). */
  stateVariants?: Partial<Record<UiState, FrameStateVariant>>
  /** Shallow-merge into props per page uiState. */
  stateOverrides?: Partial<
    Record<UiState, Record<string, string | number | boolean>>
  >
}

export type ElementProps = {
  text?: string
  title?: string
  description?: string
  tag?: string
  color?: string
  background?: string
  borderColor?: string
  radius?: number
  fontsize?: number
  height?: number
  disabled?: boolean
  fontWeight?: string
  statusText?: string
  statusTone?: string
  highlight?: "default" | "success" | "warning" | "danger"
  checked?: boolean
  label?: string
  value?: string
}

export type ProtoElement = {
  id: string
  pageId: string
  name: string
  role: "title" | "input" | "button" | "tip" | "link" | "text" | "other"
  docClauseId: string | null
  note?: string
  props: ElementProps
  interactions?: ProtoInteraction[]
}

export type ProtoPage = {
  id: string
  name: string
  order: number
  tree?: FrameNode
  preview_image_data_url?: string
}

export type ProtoChange = {
  id: string
  text: string
  kind: string
  scope: string
  source: "ai" | "prop" | "system"
  at: string
  by: string
}

export type ProtoDocument = {
  needId: string
  version: number
  status: ProtoStatus
  fidelity: ProtoFidelity
  layoutIntent?: LayoutIntent
  viewport: { w: number; h: number }
  pages: ProtoPage[]
  elements: ProtoElement[]
  changes: ProtoChange[]
  /** One-level undo snapshot; must not nest another previousSnapshot. */
  previousSnapshot?: Omit<ProtoDocument, "previousSnapshot">
}

export type CanvasViewState = {
  pageIndex: number
  selectedElementId: string | null
  uiState: UiState
  fidelity: ProtoFidelity
  rightTab: RightTab
  aiOpen: boolean
  canvasMode: CanvasMode
  previewToast: string | null
}
