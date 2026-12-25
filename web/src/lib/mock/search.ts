import { computeStage, stageLabel } from "./stage"
import { mockDb } from "./db"
import type { SearchHit } from "./types"

/** Live ⌘K index from current mock store (needs / threads / decisions / library / inbox). */
export const buildSearchIndex = (): SearchHit[] => {
  const hits: SearchHit[] = []

  mockDb.needs.forEach((need) => {
    const stage = computeStage(need.id, mockDb)
    hits.push({
      group: "需求",
      title: need.name,
      detail: `需求 · ${stageLabel(stage)}`,
      href: `/make/${need.id}`,
    })
  })

  mockDb.threadOrder.forEach((id) => {
    const thread = mockDb.threads[id]
    if (!thread) return
    hits.push({
      group: "对话",
      title: thread.title,
      detail: `${thread.mode} · ${thread.updated}`,
      href: `/think/${id}`,
    })
  })

  Object.entries(mockDb.decisions).forEach(([threadId, decision]) => {
    const need =
      mockDb.needs.find((item) => item.chatId === threadId) ??
      mockDb.needs.find((item) => item.decisionId === decision.id)
    hits.push({
      group: "结论",
      title: decision.title || "结论",
      detail: `${decision.decided.length} 条已定 · ${decision.pending.length} 条待定`,
      href: `/make/${need?.id ?? "d1"}?tab=decision`,
    })
  })

  hits.push({
    group: "文档条款",
    title: "3.1 手机号 11 位，失焦校验",
    detail: "需求文档 · 登录改版",
    href: "/make/d1?tab=doc",
  })
  hits.push({
    group: "文档条款",
    title: "3.2 验证码 6 位 / 60 秒有效",
    detail: "需求文档 · 登录改版",
    href: "/make/d1?tab=doc",
  })

  mockDb.library.items.forEach((item) => {
    hits.push({
      group: "资料",
      title: item.title,
      detail: `${item.src} · 被引用 ${item.refs} 次`,
      href: "/library",
    })
  })

  mockDb.inbox.forEach((item) => {
    hits.push({
      group: "待判断",
      title: item.title,
      detail: item.tag,
      href: "/needs?tab=pending",
    })
  })

  return hits
}

export const filterSearchIndex = (
  query: string,
  limit = 12
): SearchHit[] => {
  const q = query.trim().toLowerCase()
  const all = buildSearchIndex()
  if (!q) return all.slice(0, limit)
  return all
    .filter(
      (hit) =>
        hit.title.toLowerCase().includes(q) ||
        hit.detail.toLowerCase().includes(q) ||
        hit.group.toLowerCase().includes(q)
    )
    .slice(0, limit)
}
