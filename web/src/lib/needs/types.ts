import type { ProtoDocument } from "@/lib/proto/types"

export type NeedNextAction = {
  label: string
  act: string
  need_id: string
  disabled: boolean
}

export type NeedApi = {
  id: string
  name: string
  biz_code: string | null
  biz_name: string | null
  owner_id: string
  has_decision: boolean
  proto_ready: boolean
  proto_final: boolean
  doc_ready: boolean
  pkg_ready: boolean
  tracking_ready: boolean
  ui_link: string | null
  archived: boolean
  stage: number
  stage_label: string
  next_action: NeedNextAction
  source_thread_id: string | null
  source_thread_title: string | null
  created_at: string
  updated_at: string
}

export type NeedListApi = {
  items: NeedApi[]
  total: number
}

export type DecisionItem = {
  text: string
}

export type DecisionApi = {
  id: string
  need_id: string
  thread_id: string | null
  title: string
  version: string
  decided: DecisionItem[]
  rejected: DecisionItem[]
  pending: DecisionItem[]
  sources: unknown[]
  revision: number
  created_at: string
  updated_at: string
}

export type NeedMessageRole =
  | "system"
  | "user"
  | "assistant"
  | "proto"
  | "doc"

export type NeedClientCommand = "gen_proto" | "gen_doc" | "finalize_proto"

/** Mirrors api `Gap` (schemas/doc.py); `code` stays string so new codes degrade gracefully. */
export type DocGap = {
  code: string
  message: string
  ref?: Record<string, string> | null
}

/** meta persisted on `role === "doc"` messages (doc_service.persist_doc_draft). */
export type DocMessageMeta = {
  command: "gen_doc"
  gaps: DocGap[]
  draft_version: number
  proto_version?: number
  structure_warnings?: string[]
}

export type NeedMessageMeta = {
  command?: NeedClientCommand
  gaps?: DocGap[]
  draft_version?: number
  proto_version?: number
  structure_warnings?: string[]
  version?: number
}

export type NeedMessageApi = {
  id: string
  need_id: string
  role: NeedMessageRole
  content: string
  meta: NeedMessageMeta | null
  created_at: string
}

export type NeedMessageListResponse = {
  messages: NeedMessageApi[]
}

export type NeedLibraryRef = {
  library_item_id: string
  title: string
  biz_name: string | null
  chunk_count: number
}

export type NeedLibraryRefList = {
  items: NeedLibraryRef[]
  total: number
}

export type NeedMessagePostBody = {
  content: string
  client_command?: NeedClientCommand | null
}

export type ProtoStatus = "explore" | "final"

export type ProtoOut = {
  id: string
  need_id: string
  status: ProtoStatus
  version: number
  document: ProtoDocument
  created_at: string
  updated_at: string
}

export type ProtoGenerateOut = {
  proto: ProtoOut
  message: NeedMessageApi
}

export type ProtoFinalizeOut = {
  proto: ProtoOut
  message: NeedMessageApi | null
}

export type ProtoChangeApi = {
  id: string
  text: string
  kind: string
  scope: string
  source: "ai" | "prop" | "system"
  at: string
  by: string
}

export type ProtoNlPatchOut = {
  proto: ProtoOut
  change: ProtoChangeApi
  assistant_text: string
}

export type ProtoNlPatchBody = {
  message: string
  focusElementId?: string | null
  pageId?: string | null
}

export type ProtoTreePatchBody = {
  message: string
  focusNodeId?: string
  focusElementId?: string
  pageId?: string
}

export type ProtoUndoOut = {
  proto: ProtoOut
  change?: ProtoChangeApi
  assistant_text?: string
}
