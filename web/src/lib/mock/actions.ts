import { emptyNeedState } from "./stage"
import { mockDb } from "./db"
import type { Need, Thread } from "./types"

const SOLO_REPLY =
  "收到。我先按「问题 / 不改会怎样 / 这期做到什么程度」帮你压一版，你看哪条要改、哪条能定下来。"

export const getThread = (id: string): Thread | undefined => mockDb.threads[id]

export const listThreadsGrouped = (
  query = ""
): { group: string; threads: Thread[] }[] => {
  const order = ["今天", "昨天", "更早"]
  const q = query.trim()
  const threads = mockDb.threadOrder
    .map((id) => mockDb.threads[id])
    .filter((thread): thread is Thread => Boolean(thread))
    .filter((thread) => {
      if (!q) return true
      return (
        thread.title.includes(q) ||
        (thread.question ?? "").includes(q)
      )
    })

  const groups = new Map<string, Thread[]>()
  threads.forEach((thread) => {
    const bucket = groups.get(thread.group) ?? []
    bucket.push(thread)
    groups.set(thread.group, bucket)
  })

  return order
    .filter((group) => groups.has(group))
    .map((group) => ({ group, threads: groups.get(group) ?? [] }))
}

export const appendThinkMessage = (threadId: string, text: string): void => {
  const thread = mockDb.threads[threadId]
  if (!thread) return
  const content = text.trim()
  if (!content) return

  thread.messages.push({ role: "me", text: content })
  thread.messages.push({ role: "ai", text: SOLO_REPLY })
  thread.updated = "刚刚"
  thread.group = "今天"
  if (!mockDb.threadOrder.includes(threadId)) {
    mockDb.threadOrder.unshift(threadId)
  } else {
    mockDb.threadOrder = [
      threadId,
      ...mockDb.threadOrder.filter((id) => id !== threadId),
    ]
  }
}

export const togglePickedPoint = (threadId: string, point: string): boolean => {
  const thread = mockDb.threads[threadId]
  if (!thread) return false
  const index = thread.picked.indexOf(point)
  if (index >= 0) {
    thread.picked.splice(index, 1)
    return false
  }
  thread.picked.push(point)
  return true
}

export const clearPickedPoints = (threadId: string): void => {
  const thread = mockDb.threads[threadId]
  if (!thread) return
  thread.picked = []
}

export const canCreateNeedFromThread = (threadId: string): boolean => {
  const thread = mockDb.threads[threadId]
  if (!thread) return false
  const decision = mockDb.decisions[threadId]
  return Boolean(decision) || thread.picked.length > 0
}

export const createNeedFromThread = (
  threadId: string,
  title?: string
): string => {
  const thread = mockDb.threads[threadId]
  if (!thread) {
    throw new Error("THREAD_NOT_FOUND")
  }
  if (!canCreateNeedFromThread(threadId)) {
    throw new Error("NO_DECISION")
  }

  let n = 4
  while (mockDb.needs.some((need) => need.id === `d${n}`)) n += 1
  const id = `d${n}`
  const name = (title ?? thread.title).replace(/[？?]$/, "").trim() || "未命名需求"

  const need: Need = {
    id,
    name,
    stage: 0,
    owner: mockDb.me.name,
    updated: "刚刚",
    biz: "app",
    decisionId: mockDb.decisions[threadId]?.id ?? null,
    chatId: threadId,
    protoPages: 0,
    gapCount: 0,
  }

  mockDb.needs.unshift(need)
  mockDb.needStates[id] = emptyNeedState()
  thread.needId = id
  thread.status = "done"

  return id
}

export const createSoloThread = (): string => {
  let n = 1
  while (mockDb.threads[`tn${n}`]) n += 1
  const id = `tn${n}`
  mockDb.threads[id] = {
    id,
    title: "新对话",
    needId: null,
    updated: "刚刚",
    group: "今天",
    mode: "solo",
    status: "open",
    picked: [],
    drawer: { sources: [], related: [], branches: [] },
    messages: [],
  }
  mockDb.threadOrder.unshift(id)
  return id
}

export const needName = (needId: string | null): string => {
  if (!needId) return "需求"
  return mockDb.needs.find((need) => need.id === needId)?.name ?? "需求"
}
