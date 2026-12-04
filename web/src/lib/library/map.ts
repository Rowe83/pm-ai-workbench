import { SOURCE_KIND_LABEL } from "./constants"
import type {
  BizLine,
  LibraryApiItem,
  LibraryViewItem,
  RetrieveHit,
} from "./types"

const formatTime = (iso: string): string => {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return date.toLocaleString("zh-CN", {
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })
}

export const mapLibraryItem = (item: LibraryApiItem): LibraryViewItem => {
  const kind = item.kind === "need" ? "need" : "item"
  return {
    id: item.id,
    kind,
    needId: item.need_id ?? undefined,
    biz: item.biz_code ?? "",
    bizName: item.biz_name ?? item.biz_code ?? "",
    type: item.type,
    title: item.title,
    src: SOURCE_KIND_LABEL[item.source_kind] ?? item.source_kind,
    time: item.archived_at || formatTime(item.updated_at),
    level: item.level,
    snip: item.snippet,
    keywords: item.keywords ?? [],
    refs: item.ref_count,
    stale: item.stale,
    staleNote: item.stale_note ?? undefined,
    sourceUri: item.source_uri ?? undefined,
  }
}

export const mapRetrieveHit = (
  hit: RetrieveHit,
  bizLines: BizLine[] = []
): LibraryViewItem => {
  const line = bizLines.find((row) => row.id === hit.biz_line_id)
  const chunk = (hit.chunk_content || "").trim()
  return {
    id: hit.id,
    kind: "item",
    biz: line?.code ?? "",
    bizName: line?.name ?? line?.code ?? "",
    type: hit.type,
    title: hit.title,
    src: "检索",
    time: "",
    level: hit.level,
    snip: hit.snippet,
    refs: 0,
    stale: false,
    hitSnippet: chunk ? chunk.slice(0, 160) : undefined,
  }
}

export const countByType = (
  items: LibraryViewItem[],
  type: string
): number => items.filter((item) => item.type === type).length

export const filterByTypeAndQuery = (
  items: LibraryViewItem[],
  type: string,
  query: string
): LibraryViewItem[] => {
  let rows = items
  if (type) rows = rows.filter((item) => item.type === type)
  const q = query.trim()
  if (q) {
    rows = rows.filter(
      (item) => item.title.includes(q) || item.snip.includes(q)
    )
  }
  return rows
}
