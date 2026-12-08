import type {
  ElementProps,
  FrameNode,
  ProtoChange,
  ProtoDocument,
  ProtoPage,
} from "./types"

const nowLabel = () => "刚刚"

const syncNodeProps = (
  node: FrameNode,
  elementId: string,
  patch: ElementProps
): FrameNode => {
  const children = node.children?.map((child) =>
    syncNodeProps(child, elementId, patch)
  )
  const withChildren = children ? { ...node, children } : { ...node }
  if (node.bindElementId !== elementId) {
    return withChildren
  }

  const props = { ...(node.props ?? {}) }
  const style = { ...(node.style ?? {}) }

  if (patch.text !== undefined) {
    props.text = patch.text
    if (patch.title === undefined) props.title = patch.text
    if (typeof props.label === "string") props.label = patch.text
  }
  if (patch.title !== undefined) {
    props.title = patch.title
    if (patch.text === undefined) props.text = patch.title
  }
  if (patch.description !== undefined) {
    props.description = patch.description
  }
  if (patch.tag !== undefined) {
    props.tag = patch.tag
  }
  if (patch.disabled !== undefined) {
    props.disabled = patch.disabled
  }
  if (patch.background !== undefined) {
    style.background = patch.background
  }
  if (patch.color !== undefined) {
    style.color = patch.color
  }
  if (patch.radius !== undefined) {
    style.borderRadius = `${patch.radius}px`
  }
  if (patch.fontsize !== undefined) {
    style.fontSize = patch.fontsize
  }
  if (patch.fontWeight !== undefined) {
    style.fontWeight = patch.fontWeight
  }

  return {
    ...withChildren,
    props,
    style,
  }
}

const syncBoundTreeProps = (
  pages: ProtoPage[],
  elementId: string,
  patch: ElementProps
): ProtoPage[] =>
  pages.map((page) => {
    if (!page.tree) return page
    return {
      ...page,
      tree: syncNodeProps(page.tree, elementId, patch),
    }
  })

export const applyElementProps = (
  doc: ProtoDocument,
  elementId: string,
  patch: ElementProps,
  source: ProtoChange["source"],
  summary: string
): ProtoDocument => {
  const elements = doc.elements.map((element) => {
    if (element.id !== elementId) return element
    const nextProps = { ...element.props, ...patch }
    const nextName =
      typeof patch.text === "string" && patch.text.trim()
        ? patch.text.trim().slice(0, 24)
        : element.name
    return {
      ...element,
      name: nextName,
      props: nextProps,
    }
  })

  const change: ProtoChange = {
    id: `ch-${Date.now()}`,
    text: summary,
    kind: source === "ai" ? "交互" : "视觉",
    scope: `登录页 · ${elements.find((item) => item.id === elementId)?.name ?? elementId}`,
    source,
    at: nowLabel(),
    by: source === "ai" ? "AI" : "你",
  }

  return {
    ...doc,
    pages: syncBoundTreeProps(doc.pages, elementId, patch),
    elements,
    changes: [change, ...doc.changes],
  }
}

/** Naive local AI: map common chips / free text to prop patches. */
export const interpretAiPatch = (
  message: string,
  elementId: string,
  current: ElementProps
): { patch: ElementProps; summary: string } | null => {
  const text = message.trim()
  if (!text) return null

  if (/绿|青绿/.test(text)) {
    return {
      patch: { background: "#25a97a", color: "#25a97a" },
      summary: "主色改为青绿",
    }
  }
  if (/蓝/.test(text)) {
    return {
      patch: { background: "#5b5bea", color: "#5b5bea" },
      summary: "主色改回品牌蓝",
    }
  }
  if (/圆角|大一点/.test(text)) {
    const radius = Math.min(20, (current.radius ?? 9) + 4)
    return { patch: { radius }, summary: `圆角调整为 ${radius}px` }
  }
  if (/置灰|不可点|禁用/.test(text)) {
    return { patch: { disabled: true }, summary: "置为不可点击" }
  }
  if (/可点|启用/.test(text)) {
    return { patch: { disabled: false }, summary: "恢复可点击" }
  }
  if (/加粗|粗体|bold/i.test(text)) {
    return { patch: { fontWeight: "bold" }, summary: "字体加粗" }
  }
  if (/取消加粗|不加粗|正常字重|font-?weight\s*normal/i.test(text)) {
    return { patch: { fontWeight: "normal" }, summary: "取消加粗" }
  }
  if (/已签署/.test(text) && /状态|签署|tag|右侧|改成|改为/.test(text)) {
    return { patch: { tag: "已签署" }, summary: "状态改为已签署" }
  }
  if (/未签署/.test(text) && /状态|签署|tag|右侧|改成|改为/.test(text)) {
    return { patch: { tag: "未签署" }, summary: "状态改为未签署" }
  }
  if (/状态/.test(text)) {
    const matched =
      text.match(/[「""](.+?)[」""]/) ||
      text.match(/改[成为]\s*(.+)$/)
    const next = matched?.[1]?.trim()
    if (next) {
      return { patch: { tag: next }, summary: `状态改为「${next}」` }
    }
  }
  if (/文案|改成|叫做|写成/.test(text)) {
    const matched = text.match(/[「""](.+?)[」""]/) || text.match(/改成\s*(.+)$/)
    const next = matched?.[1]?.trim() || "立即登录"
    return { patch: { text: next }, summary: `文案改为「${next}」` }
  }

  return {
    patch: { text: text.slice(0, 16) },
    summary: `按 AI 建议更新「${elementId}」`,
  }
}
