import type {
  FrameLayout,
  FrameNode,
  FrameNodeType,
  FrameStateVariant,
  LayoutIntent,
  ProtoAction,
  ProtoChange,
  ProtoDocument,
  ProtoElement,
  ProtoInteraction,
  ProtoStatus,
  UiState,
} from "./types"

const ROLES = new Set<ProtoElement["role"]>([
  "title",
  "input",
  "button",
  "tip",
  "link",
  "text",
  "other",
])

const FRAME_NODE_TYPES = new Set<FrameNodeType>([
  "stack",
  "header",
  "sidebar",
  "main",
  "section",
  "footer",
  "title",
  "subtitle",
  "field",
  "input",
  "button",
  "tip",
  "text",
  "spacer",
  // D2 UI component nodes (Phase 1)
  "PageShell",
  "Container",
  "NavBar",
  "IconButton",
  "Text",
  "TextLink",
  "Button",
  "Card",
  "List",
  "ListItem",
  "Modal",
  "StickyFooter",
  "Badge",
  "AlertBox",
  "TabBar",
  "TabItem",
  // D2 UI component nodes (Phase 2)
  "Grid",
  "KeyValueItem",
  "AgreementRow",
  "CheckboxRow",
  // D2 UI component nodes (Phase 3)
  "Skeleton",
  "StateBanner",
])

const UI_STATE_KEYS: readonly UiState[] = [
  "default",
  "empty",
  "error",
  "loading",
]

const PROP_KEYS = new Set([
  "text",
  "title",
  "description",
  "tag",
  "color",
  "background",
  "borderColor",
  "radius",
  "fontsize",
  "height",
  "disabled",
  "fontWeight",
  "statusText",
  "statusTone",
  "highlight",
  "checked",
  "label",
  "value",
])

const PROP_ALIASES: Record<string, string> = {
  border: "borderColor",
  border_color: "borderColor",
  bordercolour: "borderColor",
  borderColour: "borderColor",
  fontSize: "fontsize",
  font_size: "fontsize",
  font_weight: "fontWeight",
  fontweight: "fontWeight",
  weight: "fontWeight",
  bold: "fontWeight",
  status: "tag",
  badge: "tag",
}

const asRecord = (value: unknown): Record<string, unknown> => {
  if (typeof value === "object" && value !== null && !Array.isArray(value)) {
    return value as Record<string, unknown>
  }
  return {}
}

const normalizeRole = (value: unknown): ProtoElement["role"] => {
  if (typeof value === "string" && ROLES.has(value as ProtoElement["role"])) {
    return value as ProtoElement["role"]
  }
  return "other"
}

const NODE_PROP_KEYS = new Set([
  "text",
  "title",
  "body",
  "description",
  "tag",
  "icon",
  "ariaLabel",
  "variant",
  "tone",
  "action",
  "disabled",
  "checked",
  "size",
  "open",
  "active",
  "label",
  "value",
  "statusText",
  "statusTone",
  "highlight",
  "height",
  "width",
  "radius",
  "retryAction",
])

const NODE_STYLE_KEYS = new Set([
  "background",
  "borderRadius",
  "borderBottom",
  "borderTop",
  "borderColor",
  "color",
  "opacity",
  "height",
  "width",
  "fontSize",
  "fontWeight",
])

const normalizeNodeProps = (value: unknown): FrameNode["props"] | undefined => {
  const raw = asRecord(value)
  if (Object.keys(raw).length === 0) return undefined

  const out: Record<string, string | number | boolean> = {}
  for (const [key, v] of Object.entries(raw)) {
    if (!NODE_PROP_KEYS.has(key)) continue
    if (typeof v === "string") out[key] = v
    if (typeof v === "number") out[key] = v
    if (typeof v === "boolean") out[key] = v
  }

  return Object.keys(out).length > 0 ? out : undefined
}

const normalizeNodeStyle = (value: unknown): FrameNode["style"] | undefined => {
  const raw = asRecord(value)
  if (Object.keys(raw).length === 0) return undefined

  const out: Record<string, string | number> = {}
  for (const [key, v] of Object.entries(raw)) {
    if (!NODE_STYLE_KEYS.has(key)) continue
    if (typeof v === "string") out[key] = v
    if (typeof v === "number") out[key] = v
  }

  return Object.keys(out).length > 0 ? out : undefined
}

const normalizeProps = (
  value: unknown
): ProtoElement["props"] => {
  const raw = asRecord(value)
  const normalized: Record<string, unknown> = {}
  for (const [key, v] of Object.entries(raw)) {
    const canon = PROP_ALIASES[key] ?? key
    if (PROP_KEYS.has(canon)) normalized[canon] = v
  }
  const props: ProtoElement["props"] = {}
  for (const key of PROP_KEYS) {
    const v = normalized[key]
    if (v === undefined) continue
    if (key === "disabled" || key === "checked") {
      if (typeof v === "boolean") props[key] = v
      continue
    }
    if (key === "highlight") {
      if (typeof v === "string" && v.trim()) {
        props.highlight = v.trim() as NonNullable<
          ProtoElement["props"]["highlight"]
        >
      }
      continue
    }
    if (
      key === "statusText" ||
      key === "statusTone" ||
      key === "label" ||
      key === "value"
    ) {
      if (typeof v === "string" && v.trim()) props[key] = v.trim()
      continue
    }
    if (
      key === "radius" ||
      key === "fontsize" ||
      key === "height"
    ) {
      if (typeof v === "number") props[key] = v
      continue
    }
    if (key === "fontWeight") {
      if (v === true || v === 1) {
        props.fontWeight = "bold"
        continue
      }
      if (v === false || v === 0) {
        props.fontWeight = "normal"
        continue
      }
      if (typeof v === "string" && v.trim()) {
        const lower = v.trim().toLowerCase()
        props.fontWeight =
          lower === "bold" ||
          lower === "bolder" ||
          lower === "semibold" ||
          lower === "semi-bold"
            ? "bold"
            : lower === "normal" || lower === "regular"
              ? "normal"
              : v.trim()
      }
      continue
    }
    if (typeof v === "string") {
      props[
        key as
          | "text"
          | "title"
          | "description"
          | "tag"
          | "color"
          | "background"
          | "borderColor"
      ] = v
    }
  }
  return props
}

export const normalizeInteractions = (
  raw: unknown
): ProtoInteraction[] | undefined => {
  if (!Array.isArray(raw)) return undefined
  const out: ProtoInteraction[] = []
  for (const item of raw) {
    const row = asRecord(item)
    if (row.trigger !== "click") continue
    const actionsRaw = Array.isArray(row.actions) ? row.actions : []
    const actions: ProtoAction[] = []
    for (const a of actionsRaw) {
      const act = asRecord(a)
      if (act.kind === "navigate" && typeof act.pageId === "string") {
        actions.push({ kind: "navigate", pageId: act.pageId })
        continue
      }
      if (
        act.kind === "setUiState" &&
        (act.uiState === "default" ||
          act.uiState === "empty" ||
          act.uiState === "error" ||
          act.uiState === "loading")
      ) {
        actions.push({ kind: "setUiState", uiState: act.uiState })
        continue
      }
      if (act.kind === "showToast" && typeof act.message === "string") {
        actions.push({ kind: "showToast", message: act.message })
      }
    }
    if (actions.length > 0) {
      out.push({ trigger: "click", actions })
    }
  }
  return out.length > 0 ? out : undefined
}

const LAYOUT_DIRECTIONS = new Set(["row", "column"])
const LAYOUT_JUSTIFY = new Set([
  "start",
  "center",
  "end",
  "between",
  "around",
])
const LAYOUT_ALIGN = new Set(["start", "center", "end", "stretch", "between"])

const LAYOUT_JUSTIFY_ALIASES: Record<string, NonNullable<FrameLayout["justify"]>> =
  {
    "space-between": "between",
    "flex-start": "start",
    "flex-end": "end",
  }

const LAYOUT_ALIGN_ALIASES: Record<string, NonNullable<FrameLayout["align"]>> =
  {
    "flex-start": "start",
    "flex-end": "end",
    "space-between": "between",
  }

const normalizeFrameLayout = (value: unknown): FrameLayout | undefined => {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return undefined
  }
  const raw = value as Record<string, unknown>
  const layout: FrameLayout = {}

  if (typeof raw.direction === "string" && LAYOUT_DIRECTIONS.has(raw.direction)) {
    layout.direction = raw.direction as NonNullable<FrameLayout["direction"]>
  }

  if (typeof raw.justify === "string") {
    const justifyCanon =
      LAYOUT_JUSTIFY_ALIASES[raw.justify] ??
      (LAYOUT_JUSTIFY.has(raw.justify)
        ? (raw.justify as NonNullable<FrameLayout["justify"]>)
        : undefined)
    if (justifyCanon) layout.justify = justifyCanon
  }

  if (typeof raw.align === "string") {
    const alignCanon =
      LAYOUT_ALIGN_ALIASES[raw.align] ??
      (LAYOUT_ALIGN.has(raw.align)
        ? (raw.align as NonNullable<FrameLayout["align"]>)
        : undefined)
    if (alignCanon) layout.align = alignCanon
  }

  if (typeof raw.columns === "number" && Number.isFinite(raw.columns)) {
    layout.columns = raw.columns
  }

  if (
    raw.marginTop !== undefined &&
    typeof raw.marginTop !== "boolean" &&
    typeof raw.marginTop === "string" &&
    raw.marginTop.trim()
  ) {
    layout.marginTop = raw.marginTop
  } else if (typeof raw.marginTop === "number") {
    layout.marginTop = String(raw.marginTop)
  }

  if (raw.gap !== undefined && typeof raw.gap !== "boolean") {
    if (typeof raw.gap === "number") {
      layout.gap = raw.gap
    } else if (typeof raw.gap === "string" && raw.gap.trim()) {
      layout.gap = raw.gap
    }
  }

  if (raw.flex !== undefined && typeof raw.flex !== "boolean") {
    if (typeof raw.flex === "number") {
      layout.flex = raw.flex
    } else if (typeof raw.flex === "string" && raw.flex.trim()) {
      layout.flex = raw.flex
    }
  }

  if (raw.padding !== undefined && typeof raw.padding !== "boolean") {
    if (typeof raw.padding === "number") {
      layout.padding = String(raw.padding)
    } else if (typeof raw.padding === "string" && raw.padding.trim()) {
      layout.padding = raw.padding
    }
  }

  if (raw.margin !== undefined && typeof raw.margin !== "boolean") {
    if (typeof raw.margin === "number") {
      layout.margin = String(raw.margin)
    } else if (typeof raw.margin === "string" && raw.margin.trim()) {
      layout.margin = raw.margin
    }
  }

  return Object.keys(layout).length > 0 ? layout : undefined
}

const normalizeStateVariants = (value: unknown): FrameNode["stateVariants"] => {
  const raw = asRecord(value)
  if (Object.keys(raw).length === 0) return undefined

  const out: Partial<Record<UiState, FrameStateVariant>> = {}
  for (const key of UI_STATE_KEYS) {
    const entry = asRecord(raw[key])
    if (Object.keys(entry).length === 0) continue
    if (!Array.isArray(entry.children)) continue
    const children = entry.children
      .map((child) => normalizeFrameNode(child))
      .filter((child): child is FrameNode => child !== undefined)
    out[key] = { children }
  }

  return Object.keys(out).length > 0 ? out : undefined
}

const normalizeStateOverrides = (
  value: unknown
): FrameNode["stateOverrides"] => {
  const raw = asRecord(value)
  if (Object.keys(raw).length === 0) return undefined

  const out: NonNullable<FrameNode["stateOverrides"]> = {}
  for (const key of UI_STATE_KEYS) {
    const props = normalizeNodeProps(raw[key])
    if (props) out[key] = props
  }

  return Object.keys(out).length > 0 ? out : undefined
}

export const normalizeFrameNode = (value: unknown): FrameNode | undefined => {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return undefined
  }
  const raw = value as Record<string, unknown>
  if (typeof raw.id !== "string") return undefined
  if (
    typeof raw.type !== "string" ||
    !FRAME_NODE_TYPES.has(raw.type as FrameNodeType)
  ) {
    return undefined
  }

  const node: FrameNode = {
    id: raw.id,
    type: raw.type as FrameNodeType,
  }

  if (typeof raw.bindElementId === "string") {
    node.bindElementId = raw.bindElementId
  }

  const layout = normalizeFrameLayout(raw.layout)
  if (layout) {
    node.layout = layout
  }

  const props = normalizeNodeProps(raw.props)
  if (props) {
    node.props = props
  }

  const style = normalizeNodeStyle(raw.style)
  if (style) {
    node.style = style
  }

  if (Array.isArray(raw.children)) {
    const children = raw.children
      .map((child) => normalizeFrameNode(child))
      .filter((child): child is FrameNode => child !== undefined)
    if (children.length > 0) node.children = children
  }

  const stateVariants = normalizeStateVariants(raw.stateVariants)
  if (stateVariants) node.stateVariants = stateVariants

  const stateOverrides = normalizeStateOverrides(raw.stateOverrides)
  if (stateOverrides) node.stateOverrides = stateOverrides

  return node
}

const normalizeLayoutIntent = (value: unknown): LayoutIntent | undefined => {
  if (value === "h5" || value === "admin") return value
  return undefined
}

/** Map API / LLM document JSON into canvas ProtoDocument for PhoneStage. */
export const normalizeApiProtoDocument = (
  needId: string,
  status: ProtoStatus,
  version: number,
  document: unknown
): ProtoDocument => {
  const root = asRecord(document)
  const fidelity =
    root.fidelity === "L1" || root.fidelity === "L3" ? root.fidelity : "L2"
  const layoutIntent = normalizeLayoutIntent(root.layoutIntent)
  const viewportRaw = asRecord(root.viewport)
  const viewport = {
    w: typeof viewportRaw.w === "number" ? viewportRaw.w : 375,
    h: typeof viewportRaw.h === "number" ? viewportRaw.h : 600,
  }
  const pagesRaw = Array.isArray(root.pages) ? root.pages : []
  const pages = pagesRaw.map((item, index) => {
    const page = asRecord(item)
    const tree = normalizeFrameNode(page.tree)
    return {
      id: typeof page.id === "string" ? page.id : `page-${index}`,
      name: typeof page.name === "string" ? page.name : `页面 ${index + 1}`,
      order: typeof page.order === "number" ? page.order : index,
      ...(tree ? { tree } : {}),
    }
  })
  const elementsRaw = Array.isArray(root.elements) ? root.elements : []
  const elements: ProtoElement[] = elementsRaw.map((item, index) => {
    const el = asRecord(item)
    const interactions = normalizeInteractions(el.interactions)
    return {
      id: typeof el.id === "string" ? el.id : `el-${index}`,
      pageId:
        typeof el.pageId === "string"
          ? el.pageId
          : pages[0]?.id ?? "page-0",
      name: typeof el.name === "string" ? el.name : `元素 ${index + 1}`,
      role: normalizeRole(el.role),
      docClauseId:
        typeof el.docClauseId === "string"
          ? el.docClauseId
          : el.docClauseId === null
            ? null
            : null,
      note: typeof el.note === "string" ? el.note : undefined,
      props: normalizeProps(el.props),
      ...(interactions ? { interactions } : {}),
    }
  })
  const changesRaw = Array.isArray(root.changes) ? root.changes : []
  const changes: ProtoChange[] = changesRaw.map((item, index) => {
    const ch = asRecord(item)
    const sourceRaw = ch.source
    const source: ProtoChange["source"] =
      sourceRaw === "ai" || sourceRaw === "prop" || sourceRaw === "system"
        ? sourceRaw
        : "system"
    return {
      id: typeof ch.id === "string" ? ch.id : `ch-${index}`,
      text: typeof ch.text === "string" ? ch.text : "",
      kind: typeof ch.kind === "string" ? ch.kind : "",
      scope: typeof ch.scope === "string" ? ch.scope : "",
      source,
      at: typeof ch.at === "string" ? ch.at : "",
      by: typeof ch.by === "string" ? ch.by : "",
    }
  })

  const base: ProtoDocument = {
    needId: typeof root.needId === "string" ? root.needId : needId,
    version: typeof root.version === "number" ? root.version : version,
    status: root.status === "final" || root.status === "explore"
      ? root.status
      : status,
    fidelity,
    ...(layoutIntent ? { layoutIntent } : {}),
    viewport,
    pages: pages.length > 0 ? pages : [{ id: "page-0", name: "页面 1", order: 0 }],
    elements,
    changes,
  }

  if (root.previousSnapshot !== undefined && root.previousSnapshot !== null) {
    const snapRaw = asRecord(root.previousSnapshot)
    // One level only: drop any nested previousSnapshot before normalize.
    const { previousSnapshot: _nested, ...flatSnap } = snapRaw
    void _nested
    const nested = normalizeApiProtoDocument(
      needId,
      base.status,
      base.version,
      flatSnap
    )
    const { previousSnapshot: _omit, ...snapshot } = nested
    void _omit
    base.previousSnapshot = snapshot
  }

  return ensureSelectableBindings(base)
}

/** D2 leaves that should be pickable in the canvas for AI / prop edits. */
const SELECTABLE_D2_TYPES = new Set<FrameNodeType>([
  "Button",
  "Text",
  "TextLink",
  "IconButton",
  "ListItem",
  "Badge",
  "AlertBox",
  "TabItem",
  "Modal",
  "KeyValueItem",
  "AgreementRow",
  "CheckboxRow",
  "StateBanner",
])

const roleFromD2Type = (
  type: FrameNodeType,
  props: Record<string, string | number | boolean> | undefined
): ProtoElement["role"] => {
  if (type === "Button" || type === "IconButton") return "button"
  if (type === "TextLink") return "link"
  if (type === "Text") {
    const variant = props?.variant
    if (variant === "navTitle" || variant === "titleMd") return "title"
    return "text"
  }
  if (type === "AlertBox") return "tip"
  return "other"
}

const labelFromD2Node = (node: FrameNode): string => {
  const props = node.props ?? {}
  const candidates = [
    props.text,
    props.title,
    props.label,
    props.ariaLabel,
    props.description,
    props.body,
  ]
  for (const value of candidates) {
    if (typeof value === "string" && value.trim()) return value.trim()
  }
  return node.type
}

const elementPropsFromD2Node = (node: FrameNode): ProtoElement["props"] => {
  const props = node.props ?? {}
  const style = node.style ?? {}
  const out: ProtoElement["props"] = {}
  const text = labelFromD2Node(node)
  if (text) out.text = text
  if (typeof props.title === "string" && props.title.trim()) {
    out.title = props.title.trim()
  }
  if (typeof props.description === "string" && props.description.trim()) {
    out.description = props.description.trim()
  }
  if (typeof props.tag === "string" && props.tag.trim()) {
    out.tag = props.tag.trim()
  }
  if (typeof props.statusText === "string" && props.statusText.trim()) {
    out.statusText = props.statusText.trim()
  }
  if (typeof props.statusTone === "string" && props.statusTone.trim()) {
    out.statusTone = props.statusTone.trim()
  }
  if (typeof props.highlight === "string" && props.highlight.trim()) {
    out.highlight = props.highlight.trim() as NonNullable<
      ProtoElement["props"]["highlight"]
    >
  }
  if (typeof props.checked === "boolean") out.checked = props.checked
  if (typeof props.label === "string" && props.label.trim()) {
    out.label = props.label.trim()
  }
  if (typeof props.value === "string" && props.value.trim()) {
    out.value = props.value.trim()
  }
  if (typeof props.disabled === "boolean") out.disabled = props.disabled
  if (typeof style.background === "string") out.background = style.background
  if (typeof style.color === "string") out.color = style.color
  if (typeof style.borderRadius === "number") out.radius = style.borderRadius
  if (
    typeof style.borderRadius === "string" &&
    /^-?\d+(\.\d+)?px$/.test(style.borderRadius)
  ) {
    out.radius = Number.parseFloat(style.borderRadius)
  }
  return out
}

const bindVariantSubtree = (
  node: FrameNode,
  pageId: string,
  elementsById: Map<string, ProtoElement>
): FrameNode["stateVariants"] => {
  if (!node.stateVariants) return undefined
  const nextVariants: NonNullable<FrameNode["stateVariants"]> = {}
  for (const key of UI_STATE_KEYS) {
    const variant = node.stateVariants[key]
    if (!variant) continue
    nextVariants[key] = {
      children: variant.children.map((child) =>
        bindSelectableNode(child, pageId, elementsById)
      ),
    }
  }
  return Object.keys(nextVariants).length > 0 ? nextVariants : undefined
}

const bindSelectableNode = (
  node: FrameNode,
  pageId: string,
  elementsById: Map<string, ProtoElement>
): FrameNode => {
  const children = node.children?.map((child) =>
    bindSelectableNode(child, pageId, elementsById)
  )
  const stateVariants = bindVariantSubtree(node, pageId, elementsById)
  let next: FrameNode =
    children !== undefined ? { ...node, children } : { ...node }
  if (stateVariants) next = { ...next, stateVariants }

  if (!SELECTABLE_D2_TYPES.has(node.type)) {
    return next
  }

  const existingBind = node.bindElementId?.trim()
  if (existingBind && elementsById.has(existingBind)) {
    return { ...next, bindElementId: existingBind }
  }

  const elementId = existingBind || `el-${node.id}`
  if (!elementsById.has(elementId)) {
    const created: ProtoElement = {
      id: elementId,
      pageId,
      name: labelFromD2Node(node).slice(0, 24),
      role: roleFromD2Type(node.type, node.props),
      docClauseId: null,
      props: elementPropsFromD2Node(node),
    }
    elementsById.set(elementId, created)
  }

  return { ...next, bindElementId: elementId }
}

/** Ensure D2 interactive leaves have bindElementId + matching elements for canvas select/edit. */
export const ensureSelectableBindings = (
  doc: ProtoDocument
): ProtoDocument => {
  const elementsById = new Map(doc.elements.map((el) => [el.id, el]))
  const pages = doc.pages.map((page) => {
    if (!page.tree) return page
    return {
      ...page,
      tree: bindSelectableNode(page.tree, page.id, elementsById),
    }
  })
  return {
    ...doc,
    pages,
    elements: Array.from(elementsById.values()),
  }
}