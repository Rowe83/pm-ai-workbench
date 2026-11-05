import type { ElementProps, ProtoChange, ProtoDocument } from "./types"

const nowLabel = () => "刚刚"

export const applyElementProps = (
  doc: ProtoDocument,
  elementId: string,
  patch: ElementProps,
  source: ProtoChange["source"],
  summary: string
): ProtoDocument => {
  const elements = doc.elements.map((element) => {
    if (element.id !== elementId) return element
    return {
      ...element,
      props: { ...element.props, ...patch },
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

  if (/绿/.test(text)) {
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
