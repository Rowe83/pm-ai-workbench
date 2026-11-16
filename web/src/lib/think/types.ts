export type ThreadMode = "solo"
export type ThreadStatus = "open" | "done"
export type ThreadMessageRole = "user" | "assistant"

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

export type ThreadGroup = {
  group: string
  threads: ThreadSummary[]
}
