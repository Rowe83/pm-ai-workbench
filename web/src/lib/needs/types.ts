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
  created_at: string
  updated_at: string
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

export type NeedMessageApi = {
  id: string
  need_id: string
  role: NeedMessageRole
  content: string
  meta: { command?: NeedClientCommand } | null
  created_at: string
}

export type NeedMessageListResponse = {
  messages: NeedMessageApi[]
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
