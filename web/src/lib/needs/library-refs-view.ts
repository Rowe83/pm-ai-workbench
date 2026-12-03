import type { NeedLibraryRef } from "./types"

export type LibraryRefsPanelState = "loading" | "error" | "empty" | "list"

export const libraryRefHref = (itemId: string): string =>
  `/library?item=${encodeURIComponent(itemId)}`

export const libraryRefSummary = (item: NeedLibraryRef): string => {
  const parts: string[] = []
  if (item.biz_name) parts.push(item.biz_name)
  parts.push(`${item.chunk_count} 段引用`)
  return parts.join(" · ")
}

export const libraryRefsPanelState = ({
  items,
  loading,
  error,
}: {
  items: NeedLibraryRef[]
  loading?: boolean
  error?: string | null
}): LibraryRefsPanelState => {
  if (loading) return "loading"
  if (error) return "error"
  if (items.length === 0) return "empty"
  return "list"
}
