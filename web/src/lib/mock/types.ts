export const STAGES = ["聊清楚", "出原型", "改原型", "出文档", "已交付"] as const

export type StageIndex = 0 | 1 | 2 | 3 | 4

export type NeedPipelineState = {
  protoReady: boolean
  protoFinal: boolean
  docReady: boolean
  pkgReady: boolean
  changes: ChangeItem[]
}

export type ChangeItem = {
  id: string
  text: string
  kind: string
  scope: string
  time: string
  by: string
}

export type DotTone = "brand" | "amber" | "gray" | "red" | "green"

export type TodayContinueItem = {
  id: string
  name: string
  stage: StageIndex
  next: string
  time: string
  dot: DotTone
}

export type TodayTodoItem = {
  id: string
  title: string
  sub: string
  act: string
  href: string
  tone: DotTone
}

export type ChatMessage = {
  role: "me" | "ai" | "sys"
  text: string
  at?: string
}

export type ThreadDrawer = {
  sources: { title: string; level: string }[]
  related: { title: string }[]
  branches: { title: string; active: boolean }[]
}

export type ThinkMode = "solo" | "debate" | "panel" | "compare"

export type Thread = {
  id: string
  title: string
  question?: string
  needId: string | null
  updated: string
  group: string
  mode: ThinkMode
  status: "open" | "archived" | "done"
  picked: string[]
  messages: ChatMessage[]
  drawer: ThreadDrawer
}

export type DecisionItem = {
  text: string
  basis?: string
  from?: string
  why?: string
  owner?: string
  due?: string
}

export type Decision = {
  id: string
  title: string
  version: string
  from: string
  updated: string
  decided: DecisionItem[]
  rejected: DecisionItem[]
  pending: DecisionItem[]
  sources: string[]
}

export type NeedArchive = {
  version: string
  at: string
  doc: string
  pages: number
  reviewers: number
  decided: { text: string; why: string }[]
  timeline: { version: string; at: string; note: string }[]
}

export type NeedUiLink = {
  link: string
  project: string
  owner: string
  version: string
  at: string
}

export type NeedTracking = {
  ready: boolean
  version: string | null
}

export type Need = {
  id: string
  name: string
  /** Stored stage hint once a decision exists; computeStage may override. */
  stage: StageIndex
  owner: string
  updated: string
  biz: string
  chatId: string | null
  decisionId: string | null
  protoPages: number
  gapCount: number
  archived?: boolean
  archive?: NeedArchive
  refs?: string[]
  ui?: NeedUiLink
  tracking?: NeedTracking
}

export type ProtoElement = {
  id: string
  name: string
  doc: string | null
  decide?: number
  note?: string
}

export type ProtoSnapshot = {
  pages: string[]
  elements: ProtoElement[]
  fidelity: "L1" | "L2" | "L3"
  draftKind: "explore" | "final"
}

export type DocGap = {
  text: string
  from: string
}

export type DocSnapshot = {
  meta: {
    version: string
    fromProto: string
    fromDecision: string
    changes: number
  }
  gaps: DocGap[]
}

export type LibraryBiz = {
  key: string
  title: string
  owner: string
  desc: string
}

export type LibraryType = {
  key: string
  title: string
}

export type LibraryItem = {
  id: string
  biz: string
  type: string
  title: string
  src: string
  time: string
  level: "L1" | "L2" | "L3"
  snip: string
  refs: number
  stale?: boolean
  staleNote?: string
  /** Present when item is a projected archived need. */
  kind?: "need"
  needId?: string
}

export type LibraryConn = {
  name: string
  ok: boolean
  last: string
  interval: string
}

export type DesignSystemSnapshot = {
  name: string
  version: string
  from: string
  owner: string
  updated: string
  sync: string
  colors: { name: string; value: string }[]
  fonts: { name: string; value: string }[]
  tokens: { key: string; value: string }[]
  comps: string[]
  rules: string[]
  usage: { needs: number; protos: number }
}

export type InboxItem = {
  id: string
  title: string
  source: string
  tag: string
  rice: string
  chatId?: string
}

export type SettingsSnapshot = {
  models: { providers: string[] }
  compliance: { l3: string; redwords: number; audits: number }
  connector: {
    status: "ok" | "warn" | "error"
    detail: string
    scope: string
  }
}

export type SearchHit = {
  group: string
  title: string
  detail: string
  href: string
}

export type ShareComment = {
  id: string
  text: string
  at: string
  by: string
}

export type NeedChatDelta = {
  kind: "delta"
  accepted: boolean
  rejected?: boolean
  version?: number
  decided: { text: string; basis: string }[]
  pending: { text: string }[]
}

export type NeedChatProto = {
  kind: "proto"
  version: number
  at: string
  changes: string[]
  gaps: number
}

export type NeedChatDoc = {
  kind: "doc"
  version: string
  at: string
  chapters: number
  clauses: number
}

export type NeedChatMsg =
  | ChatMessage
  | NeedChatDelta
  | NeedChatProto
  | NeedChatDoc
  | { kind: "ai"; text: string }

export type NeedChat = {
  version: number
  docReady: boolean
  msgs: NeedChatMsg[]
}

export type NextActionAct =
  | "go-ws"
  | "gen-proto"
  | "finalize"
  | "ui-link"
  | "gen-doc"
  | "trk-gen"
  | "pack"
  | ""

export type NextAction = {
  label: string
  act: NextActionAct
  needId: string
  disabled?: boolean
}

export type MockDb = {
  me: { name: string; role: string }
  stages: readonly string[]
  /** Per-need pipeline flags — never share mutable state across needs. */
  needStates: Record<string, NeedPipelineState>
  today: {
    stats: { pending: number; drafts: number }
    continueList: TodayContinueItem[]
    todo: TodayTodoItem[]
  }
  threads: Record<string, Thread>
  threadOrder: string[]
  decisions: Record<string, Decision>
  needs: Need[]
  proto: ProtoSnapshot
  doc: DocSnapshot
  library: {
    biz: LibraryBiz[]
    common: { key: string; title: string }[]
    types: LibraryType[]
    conn: LibraryConn
    items: LibraryItem[]
  }
  designSystem: DesignSystemSnapshot
  inbox: InboxItem[]
  settings: SettingsSnapshot
  needChats: Record<string, NeedChat>
}
