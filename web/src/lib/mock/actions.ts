import { emptyNeedState, getNeedState } from "./stage"
import { mockDb } from "./db"
import type { Need, NeedChat, NeedChatMsg, Thread } from "./types"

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

const nowHM = () => {
  const now = new Date()
  return `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`
}

export const emptyNeedChat = (): NeedChat => ({
  version: 0,
  docReady: false,
  msgs: [
    {
      kind: "ai",
      text: "这条需求刚建，还没聊过。直接说你想解决什么问题——改需求、出原型、改原型、出文档，都在这一个框里。",
    },
  ],
})

export const needChatOf = (needId: string): NeedChat => {
  if (!mockDb.needChats[needId]) {
    mockDb.needChats[needId] = emptyNeedChat()
  }
  return mockDb.needChats[needId]
}

export const needDecisionOf = (needId: string) => {
  const need = mockDb.needs.find((item) => item.id === needId)
  if (!need?.chatId) return undefined
  return mockDb.decisions[need.chatId]
}

export const acceptNeedDelta = (needId: string, msgIndex: number): void => {
  const chat = needChatOf(needId)
  const msg = chat.msgs[msgIndex]
  if (!msg || !("kind" in msg) || msg.kind !== "delta") return
  msg.accepted = true
  msg.rejected = false

  const decision = needDecisionOf(needId)
  if (!decision) return
  msg.decided.forEach((item) => {
    if (!decision.decided.some((row) => row.text === item.text)) {
      decision.decided.push({
        text: item.text,
        basis: item.basis,
        from: "工作区增量卡",
      })
    }
  })
  msg.pending.forEach((item) => {
    if (!decision.pending.some((row) => row.text === item.text)) {
      decision.pending.push({ text: item.text, owner: "你", due: "待定" })
    }
  })
}

export const rejectNeedDelta = (needId: string, msgIndex: number): void => {
  const chat = needChatOf(needId)
  const msg = chat.msgs[msgIndex]
  if (!msg || !("kind" in msg) || msg.kind !== "delta") return
  msg.accepted = false
  msg.rejected = true
}

export const generateProtoInChat = (needId: string, echo = false): void => {
  const chat = needChatOf(needId)
  if (echo) {
    chat.msgs.push({ role: "me", text: "生成原型", at: nowHM() })
  }
  chat.version += 1
  const state = getNeedState(needId, mockDb)
  state.protoReady = true
  state.changes.push({
    id: `g${Date.now()}`,
    text:
      chat.version === 1
        ? "生成第一版原型（探索稿）"
        : `重画原型 v${chat.version}`,
    kind: "生成",
    scope: `原型 · ${mockDb.proto.pages.length} 屏`,
    time: "刚刚",
    by: chat.version === 1 ? "系统" : "你",
  })
  chat.msgs.push({
    kind: "proto",
    version: chat.version,
    at: nowHM(),
    gaps: chat.version === 1 ? 2 : 1,
    changes:
      chat.version === 1
        ? [
            `按结论生成 ${mockDb.proto.pages.length} 屏：${mockDb.proto.pages.join(" / ")}`,
            "L2 高保真，套设计系统",
          ]
        : [`按最新结论重画 ${mockDb.proto.pages.length} 屏`, "待决策项仍标黄"],
  })
  const need = mockDb.needs.find((item) => item.id === needId)
  if (need) {
    need.protoPages = mockDb.proto.pages.length
    need.updated = "刚刚"
  }
}

export const patchProtoInChat = (needId: string, text: string): void => {
  const chat = needChatOf(needId)
  if (!chat.version) {
    generateProtoInChat(needId)
    return
  }
  chat.version += 1
  const state = getNeedState(needId, mockDb)
  state.changes.push({
    id: `c${Date.now()}`,
    text: `原型 v${chat.version} · ${text.slice(0, 22)}`,
    kind: "交互",
    scope: "原型 · 登录流程",
    time: "刚刚",
    by: "你",
  })
  chat.msgs.push({
    kind: "ai",
    text: `按你说的改了，只动这一处：${text.slice(0, 26)}`,
  })
  chat.msgs.push({
    kind: "proto",
    version: chat.version,
    at: nowHM(),
    changes: [text.slice(0, 40)],
    gaps: 1,
  })
}

export const generateDocInChat = (needId: string, echo = false): void => {
  const chat = needChatOf(needId)
  if (echo) {
    chat.msgs.push({ role: "me", text: "出文档", at: nowHM() })
  }
  chat.docReady = true
  getNeedState(needId, mockDb).docReady = true
  chat.msgs.push({
    kind: "doc",
    version: "v1",
    at: nowHM(),
    chapters: 6,
    clauses: 21,
  })
  const need = mockDb.needs.find((item) => item.id === needId)
  if (need) need.updated = "刚刚"
}

export const runNeedCommand = (
  needId: string,
  command: "生成原型" | "改原型" | "出文档"
): void => {
  if (command === "生成原型") {
    generateProtoInChat(needId, true)
    return
  }
  if (command === "改原型") {
    const chat = needChatOf(needId)
    chat.msgs.push({ role: "me", text: "改原型", at: nowHM() })
    chat.msgs.push({
      kind: "ai",
      text: "直接说怎么改就行，例如「验证码改成 4 位」。",
    })
    return
  }
  generateDocInChat(needId, true)
}

export const sendNeedMessage = (needId: string, text: string): void => {
  const content = text.trim()
  if (!content) return
  const chat = needChatOf(needId)
  chat.msgs.push({ role: "me", text: content, at: nowHM() })

  if (/生成原型|出原型|画一版|做一版原型/.test(content)) {
    generateProtoInChat(needId)
    return
  }
  if (/出文档|需求文档|PRD|prd/.test(content)) {
    generateDocInChat(needId)
    return
  }
  if (/改成|改一下|换成|调整|加一个|去掉|删掉/.test(content)) {
    patchProtoInChat(needId, content)
    return
  }

  const core = content
    .replace(/[，。！？、；,.!?;：:\s]+/g, " ")
    .trim()
    .slice(0, 24)
  const delta: NeedChatMsg = {
    kind: "delta",
    accepted: false,
    decided: [{ text: core || "（按你刚才的说法）", basis: "对话 · 刚刚" }],
    pending: [],
  }
  chat.msgs.push({
    kind: "ai",
    text: "记下了。这句会改变结论，我提一条增量给你——点 ✓ 才进结论。",
  })
  chat.msgs.push(delta)
}

export const finalizeProto = (needId: string): void => {
  getNeedState(needId, mockDb).protoFinal = true
  const need = mockDb.needs.find((item) => item.id === needId)
  if (need) need.updated = "刚刚"
}

export const tagInboxItem = (inboxId: string): void => {
  const item = mockDb.inbox.find((row) => row.id === inboxId)
  if (!item) return
  item.tag = "已打标"
  if (item.rice.includes("-")) {
    item.rice = "R 5 · I 5 · C 5 · E 5"
  }
}

export const addInboxItem = (title: string): string => {
  const text = title.trim()
  if (!text) throw new Error("EMPTY_TITLE")
  let n = 1
  while (mockDb.inbox.some((row) => row.id === `in${n}`)) n += 1
  const id = `in${n}`
  mockDb.inbox.unshift({
    id,
    title: text,
    source: "手动录入",
    tag: "待打标",
    rice: "R - · I - · C - · E -",
  })
  return id
}

export const recalculateInboxRice = (): number => {
  mockDb.inbox.forEach((item, index) => {
    if (item.tag === "已打标" || item.tag === "待打标") return
    const r = 9 - (index % 5)
    const i = 8 - (index % 4)
    const c = 4 + (index % 3)
    const e = 2 + (index % 3)
    item.rice = `R ${r} · I ${i} · C ${c} · E ${e}`
  })
  return mockDb.inbox.length
}

/** Promote an inbox clue into a blank need; returns need id for /make/:id. */
export const promoteInboxToNeed = (inboxId: string): string => {
  const index = mockDb.inbox.findIndex((row) => row.id === inboxId)
  if (index < 0) throw new Error("INBOX_NOT_FOUND")
  const item = mockDb.inbox[index]

  let n = 4
  while (mockDb.needs.some((need) => need.id === `d${n}`)) n += 1
  const needId = `d${n}`
  const need: Need = {
    id: needId,
    name: item.title,
    stage: 0,
    owner: mockDb.me.name,
    updated: "刚刚",
    biz: "app",
    decisionId: null,
    chatId: null,
    protoPages: 0,
    gapCount: 0,
  }
  mockDb.needs.unshift(need)
  mockDb.needStates[needId] = emptyNeedState()
  mockDb.inbox.splice(index, 1)
  return needId
}
