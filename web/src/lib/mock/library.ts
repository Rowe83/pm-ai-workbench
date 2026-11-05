import { mockDb } from "./db"
import type { LibraryItem } from "./types"

export const needLibraryItems = (): LibraryItem[] =>
  mockDb.needs
    .filter((need) => need.archived)
    .map((need) => {
      const archive = need.archive
      return {
        id: `n-${need.id}`,
        kind: "need" as const,
        needId: need.id,
        biz: need.biz || "pt",
        type: "decision",
        title: need.name,
        src: "历史需求",
        time: archive?.at ?? need.updated,
        level: "L2" as const,
        refs: 0,
        snip: `${archive?.version ?? "已交付"} · ${archive?.pages ?? 0} 屏原型 · ${archive?.decided.length ?? 0} 条结论 · ${archive?.doc ?? ""}`,
      }
    })

export const allLibraryItems = (): LibraryItem[] =>
  mockDb.library.items.concat(needLibraryItems())

export const libraryCount = (group: string): number => {
  if (group === "all") return allLibraryItems().length
  if (group === "design") return 1
  if (group === "need") return needLibraryItems().length
  return allLibraryItems().filter((item) => item.biz === group).length
}

export const libraryTypeCount = (group: string, type: string): number => {
  const pool = filterLibraryItems(group, "", "")
  return pool.filter((item) => item.type === type).length
}

export const bizTitle = (key: string): string =>
  mockDb.library.biz.find((item) => item.key === key)?.title ?? key

export const typeTitle = (key: string): string =>
  mockDb.library.types.find((item) => item.key === key)?.title ?? key

export const filterLibraryItems = (
  group: string,
  type: string,
  query: string
): LibraryItem[] => {
  let items: LibraryItem[]
  if (group === "design") items = []
  else if (group === "need") items = needLibraryItems()
  else if (group === "all") items = allLibraryItems()
  else items = allLibraryItems().filter((item) => item.biz === group)

  if (type) items = items.filter((item) => item.type === type)
  const q = query.trim()
  if (q) {
    items = items.filter(
      (item) => item.title.includes(q) || item.snip.includes(q)
    )
  }
  return items
}
