export type HighlightSegment = {
  text: string
  hit: boolean
}

const RUN_RE = /[\u4e00-\u9fff]+|[A-Za-z0-9_]+/g

type TextRange = { start: number; end: number }

const rangesOverlap = (a: TextRange, b: TextRange): boolean =>
  !(a.end <= b.start || a.start >= b.end)

/**
 * Forward-maximum match: walk each query run left→right, always taking the
 * longest contiguous slice still present in `text` (min length 2 for CJK,
 * full token for latin). Avoids false bigrams like 码频 across 号码|频控.
 */
export const findHighlightRanges = (
  text: string,
  query: string
): TextRange[] => {
  const source = text ?? ""
  const q = (query ?? "").trim()
  if (!source || !q) return []

  const taken: TextRange[] = []
  const runs = q.match(RUN_RE) ?? []

  for (const run of runs) {
    const isCjk = /^[\u4e00-\u9fff]+$/.test(run)
    if (!isCjk) {
      const pattern = new RegExp(escapeRegExp(run), "i")
      const match = pattern.exec(source)
      if (!match || match.index === undefined) continue
      const next = {
        start: match.index,
        end: match.index + match[0].length,
      }
      if (taken.some((range) => rangesOverlap(range, next))) continue
      taken.push(next)
      continue
    }

    let cursor = 0
    while (cursor < run.length) {
      let matched = false
      for (let len = run.length - cursor; len >= 2; len -= 1) {
        const sub = run.slice(cursor, cursor + len)
        let from = 0
        while (from <= source.length) {
          const idx = source.indexOf(sub, from)
          if (idx < 0) break
          const next = { start: idx, end: idx + sub.length }
          if (!taken.some((range) => rangesOverlap(range, next))) {
            taken.push(next)
            cursor += len
            matched = true
            break
          }
          from = idx + 1
        }
        if (matched) break
      }
      if (!matched) cursor += 1
    }
  }

  return taken.sort((a, b) => a.start - b.start)
}

const escapeRegExp = (value: string): string =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")

export const highlightHitSnippet = (
  text: string,
  query: string
): HighlightSegment[] => {
  const source = text ?? ""
  if (!source) return []

  const ranges = findHighlightRanges(source, query)
  if (ranges.length === 0) {
    return [{ text: source, hit: false }]
  }

  const segments: HighlightSegment[] = []
  let cursor = 0
  for (const range of ranges) {
    if (range.start > cursor) {
      segments.push({ text: source.slice(cursor, range.start), hit: false })
    }
    segments.push({
      text: source.slice(range.start, range.end),
      hit: true,
    })
    cursor = range.end
  }
  if (cursor < source.length) {
    segments.push({ text: source.slice(cursor), hit: false })
  }
  return segments
}
