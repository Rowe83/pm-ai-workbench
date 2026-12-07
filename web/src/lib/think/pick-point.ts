/** Per-item pick keys for 「可勾选要点」: `{messageId}::{pointText}` */

const SEP = "::"

export const makePickablePointId = (
  messageId: string,
  pointText: string
): string => `${messageId}${SEP}${pointText}`

export const parsePickablePointId = (
  raw: string
): { messageId: string; pointText: string } | null => {
  const index = raw.indexOf(SEP)
  if (index <= 0) return null
  const messageId = raw.slice(0, index)
  const pointText = raw.slice(index + SEP.length)
  if (!messageId || !pointText) return null
  return { messageId, pointText }
}

export const pickPointLabel = (
  raw: string,
  resolveMessageLabel: (messageId: string) => string | null
): string => {
  const parsed = parsePickablePointId(raw)
  if (parsed) {
    const text = parsed.pointText.trim()
    return text.slice(0, 12) || parsed.messageId.slice(0, 8)
  }
  const fromMessage = resolveMessageLabel(raw)
  if (fromMessage) return fromMessage
  const trimmed = raw.trim()
  return trimmed.slice(0, 12) || raw.slice(0, 8)
}
