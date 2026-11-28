import type {
  FrameNode,
  FrameNodeType,
  LayoutIntent,
  ProtoAction,
  ProtoChange,
  ProtoDocument,
  ProtoElement,
  ProtoInteraction,
  ProtoStatus,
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
])

const PROP_KEYS = new Set([
  "text",
  "color",
  "background",
  "borderColor",
  "radius",
  "fontsize",
  "height",
  "disabled",
])

const PROP_ALIASES: Record<string, string> = {
  border: "borderColor",
  border_color: "borderColor",
  bordercolour: "borderColor",
  borderColour: "borderColor",
  fontSize: "fontsize",
  font_size: "fontsize",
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
    if (key === "disabled") {
      if (typeof v === "boolean") props.disabled = v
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
    if (typeof v === "string") {
      props[
        key as "text" | "color" | "background" | "borderColor"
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

  if (Array.isArray(raw.children)) {
    const children = raw.children
      .map((child) => normalizeFrameNode(child))
      .filter((child): child is FrameNode => child !== undefined)
    if (children.length > 0) node.children = children
  }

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
    h: typeof viewportRaw.h === "number" ? viewportRaw.h : 812,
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

  return base
}