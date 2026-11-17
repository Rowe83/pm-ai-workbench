export type ParsedSseBlock = {
  event: string
  data: unknown
}

export const parseSseBlock = (block: string): ParsedSseBlock | null => {
  const trimmed = block.replace(/^\uFEFF/, "").trimEnd()
  if (!trimmed.trim()) return null

  let event = "message"
  const dataLines: string[] = []
  for (const rawLine of trimmed.split("\n")) {
    const line = rawLine.replace(/\r$/, "")
    if (!line || line.startsWith(":")) continue
    if (line.startsWith("event:")) {
      event = line.slice(6).trim()
      continue
    }
    if (line.startsWith("data:")) {
      dataLines.push(line.slice(5).replace(/^ /, ""))
    }
  }
  if (dataLines.length === 0) return null
  const raw = dataLines.join("\n")
  try {
    return { event, data: JSON.parse(raw) as unknown }
  } catch {
    return { event, data: raw }
  }
}

export const splitSseChunks = (
  buffer: string
): { blocks: string[]; rest: string } => {
  const normalized = buffer.replace(/\r\n/g, "\n")
  const parts = normalized.split("\n\n")
  const rest = parts.pop() ?? ""
  return { blocks: parts.filter((part) => part.trim().length > 0), rest }
}
