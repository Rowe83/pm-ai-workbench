export type ThreadMode = "solo"
export type ThreadStatus = "open" | "done"
export type ThreadMessageRole = "user" | "assistant" | "system" | "delta"

export type DeltaStatus = "proposed" | "accepted" | "rejected"

export type DeltaItem = {
  text: string
  basis?: string
}

export type DeltaContent = {
  decided: DeltaItem[]
  pending: DeltaItem[]
  status: DeltaStatus
}

export type ThreadMessage = {
  id: string
  role: ThreadMessageRole
  content: string
  created_at: string
}

export type ThreadSummary = {
  id: string
  title: string
  mode: ThreadMode
  status: ThreadStatus
  need_id: string | null
  picked: string[]
  updated_at: string
}

export type ThreadDetail = ThreadSummary & {
  messages: ThreadMessage[]
  created_at: string
}

export type ThreadList = {
  items: ThreadSummary[]
  total: number
}

export type CreateThreadInput = {
  title?: string
}

export type PatchThreadInput = {
  title?: string
  picked?: string[]
}

export type AttachNeedInput = {
  title?: string
  biz_code?: string
}

export type AttachNeedResult = {
  need_id: string
  decision_id: string
  thread: ThreadSummary
}

export type ThreadGroup = {
  group: string
  threads: ThreadSummary[]
}

export type SseMeta = {
  thread_id: string
  user_message_id: string
  title: string
}

export type SseToken = {
  delta: string
}

export type SseDone = {
  assistant_message_id: string
  content: string
  title: string
}

export type SseError = {
  code: string
  message: string
}

export type SseProposal = {
  message_id: string
  decided: DeltaItem[]
  pending: DeltaItem[]
  status: "proposed"
}

export type PostThreadMessageHandlers = {
  onMeta?: (meta: SseMeta) => void
  onToken?: (token: SseToken) => void
  onDone?: (done: SseDone) => void
  onProposal?: (proposal: SseProposal) => void
  onError?: (error: SseError) => void
}

export type PostThreadMessageOptions = {
  chunkIds?: string[]
  retrieveQuery?: string
  bizLineId?: string
}
