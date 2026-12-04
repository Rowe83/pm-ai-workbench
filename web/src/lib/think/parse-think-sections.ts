export type ThinkSections = {
  body: string
  clarifying: string[]
  nextSteps: string[]
  pickable: string[]
}

const SECTION_HEADERS = [
  "澄清问题",
  "建议下一步",
  "可勾选要点",
] as const

const bulletLine = (line: string): string | null => {
  const trimmed = line.trim()
  if (!trimmed) return null
  const match = trimmed.match(/^[-*•]\s+(.+)$/)
  if (match) return match[1].trim()
  if (trimmed === "暂无") return trimmed
  return trimmed
}

const collectBullets = (block: string): string[] => {
  const items: string[] = []
  for (const line of block.split("\n")) {
    const value = bulletLine(line)
    if (value) items.push(value)
  }
  return items
}

export const parseThinkSections = (content: string): ThinkSections => {
  const text = content || ""
  const indices: { key: (typeof SECTION_HEADERS)[number]; index: number }[] = []
  for (const key of SECTION_HEADERS) {
    const marker = `## ${key}`
    const index = text.indexOf(marker)
    if (index >= 0) indices.push({ key, index })
  }
  indices.sort((a, b) => a.index - b.index)

  if (indices.length === 0) {
    return { body: text, clarifying: [], nextSteps: [], pickable: [] }
  }

  const body = text.slice(0, indices[0].index).trim()
  const blocks: Record<(typeof SECTION_HEADERS)[number], string> = {
    澄清问题: "",
    建议下一步: "",
    可勾选要点: "",
  }

  for (let i = 0; i < indices.length; i += 1) {
    const current = indices[i]
    const start = current.index + `## ${current.key}`.length
    const end = i + 1 < indices.length ? indices[i + 1].index : text.length
    blocks[current.key] = text.slice(start, end).trim()
  }

  return {
    body,
    clarifying: collectBullets(blocks["澄清问题"]),
    nextSteps: collectBullets(blocks["建议下一步"]),
    pickable: collectBullets(blocks["可勾选要点"]).filter(
      (item) => item !== "暂无"
    ),
  }
}
