import type { ThreadGroup, ThreadSummary } from "./types"

const GROUP_ORDER = ["今天", "昨天", "更早"] as const

const startOfDay = (date: Date) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()

const DAY_MS = 24 * 60 * 60 * 1000

const dayLabel = (updatedAt: Date, now: Date): (typeof GROUP_ORDER)[number] => {
  const diffDays = Math.round(
    (startOfDay(now) - startOfDay(updatedAt)) / DAY_MS
  )
  if (diffDays <= 0) return "今天"
  if (diffDays === 1) return "昨天"
  return "更早"
}

export const groupThreadsByDay = (
  threads: ThreadSummary[],
  now: Date = new Date()
): ThreadGroup[] => {
  const sorted = [...threads].sort(
    (a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at)
  )
  const buckets = new Map<string, ThreadSummary[]>()
  sorted.forEach((thread) => {
    const label = dayLabel(new Date(thread.updated_at), now)
    buckets.set(label, [...(buckets.get(label) ?? []), thread])
  })
  return GROUP_ORDER.filter((label) => buckets.has(label)).map((label) => ({
    group: label,
    threads: buckets.get(label) ?? [],
  }))
}

export const formatThreadUpdated = (
  updatedAt: string,
  now: Date = new Date()
): string => {
  const date = new Date(updatedAt)
  const pad = (value: number) => String(value).padStart(2, "0")
  if (dayLabel(date, now) === "今天") {
    return `${pad(date.getHours())}:${pad(date.getMinutes())}`
  }
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}
