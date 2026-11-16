import { formatThreadUpdated } from "@/lib/think"
import type { ThreadDetail, ThreadSummary } from "@/lib/think"

export type ChatMessageView = {
  id: string
  role: "me" | "ai"
  text: string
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

export const toChatThreadView = (detail: ThreadDetail): ChatThreadView => ({
  title: detail.title,
  mode: detail.mode,
  needId: detail.need_id,
  picked: detail.picked,
  messages: detail.messages.map((message) => ({
    id: message.id,
    role: message.role === "user" ? "me" : "ai",
    text: message.content,
  })),
})

export const toRailThreadView = (thread: ThreadSummary): RailThreadView => ({
  id: thread.id,
  title: thread.title,
  needId: thread.need_id,
  status: thread.status,
  updated: formatThreadUpdated(thread.updated_at),
})
