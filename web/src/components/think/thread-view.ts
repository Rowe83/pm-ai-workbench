import { formatThreadUpdated } from "@/lib/think"
import type {
  DeltaContent,
  DeltaItem,
  DeltaStatus,
  ThreadDetail,
  ThreadMessage,
  ThreadSummary,
} from "@/lib/think"

export type ChatMessageView =
  | { id: string; role: "me" | "ai"; text: string }
  | {
      id: string
      role: "delta"
      decided: DeltaItem[]
      pending: DeltaItem[]
      status: DeltaStatus
    }

export type ChatThreadView = {
  title: string
  mode: ThreadSummary["mode"]
  needId: string | null
  picked: string[]
  messages: ChatMessageView[]
}

export type RailThreadView = {
  id: string
  title: string
  needId: string | null
  status: ThreadSummary["status"]
  updated: string
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null

const asDeltaItem = (value: unknown): DeltaItem | null => {
  if (!isRecord(value) || typeof value.text !== "string") return null
  const item: DeltaItem = { text: value.text }
  if (typeof value.basis === "string") item.basis = value.basis
  return item
}

const asDeltaItems = (value: unknown): DeltaItem[] => {
  if (!Array.isArray(value)) return []
  const items: DeltaItem[] = []
  for (const row of value) {
    const item = asDeltaItem(row)
    if (item) items.push(item)
  }
  return items
}

const asDeltaStatus = (value: unknown): DeltaStatus => {
  if (value === "accepted" || value === "rejected" || value === "proposed") {
    return value
  }
  return "proposed"
}

export const parseDeltaContent = (content: string): DeltaContent => {
  try {
    const data: unknown = JSON.parse(content)
    if (!isRecord(data)) {
      return { decided: [], pending: [], status: "proposed" }
    }
    return {
      decided: asDeltaItems(data.decided),
      pending: asDeltaItems(data.pending),
      status: asDeltaStatus(data.status),
    }
  } catch {
    return { decided: [], pending: [], status: "proposed" }
  }
}

const toChatMessageView = (message: ThreadMessage): ChatMessageView => {
  if (message.role === "user") {
    return { id: message.id, role: "me", text: message.content }
  }
  if (message.role === "delta") {
    const delta = parseDeltaContent(message.content)
    return {
      id: message.id,
      role: "delta",
      decided: delta.decided,
      pending: delta.pending,
      status: delta.status,
    }
  }
  // assistant + system → muted/plain ai text (system stays visible after attach)
  return { id: message.id, role: "ai", text: message.content }
}

export const toChatThreadView = (detail: ThreadDetail): ChatThreadView => ({
  title: detail.title,
  mode: detail.mode,
  needId: detail.need_id,
  picked: detail.picked,
  messages: detail.messages.map(toChatMessageView),
})

export const toRailThreadView = (thread: ThreadSummary): RailThreadView => ({
  id: thread.id,
  title: thread.title,
  needId: thread.need_id,
  status: thread.status,
  updated: formatThreadUpdated(thread.updated_at),
})
