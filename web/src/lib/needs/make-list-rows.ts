import { computeStage, nextAction, stageLabel } from "../mock/stage"
import type { MockDb, Need } from "../mock/types"
import type { NeedApi } from "./types"

export type MakeListRow = {
  id: string
  name: string
  stageLabel: string
  nextLabel: string
  stage: number
  delivered: boolean
  archived: boolean
  sourceTitle: string | null
  updatedAt: string
  deletable: boolean
  demo: boolean
}

export type MergeMakeListOptions = {
  includeArchived: boolean
}

const DELIVERED_LABEL = "已交付"

export const apiNeedToRow = (need: NeedApi): MakeListRow => {
  const delivered = need.next_action.disabled || need.archived

  return {
    id: need.id,
    name: need.name,
    stageLabel: need.stage_label,
    nextLabel: delivered ? DELIVERED_LABEL : need.next_action.label,
    stage: need.stage,
    delivered,
    archived: need.archived,
    sourceTitle: need.source_thread_title,
    updatedAt: need.updated_at,
    deletable: true,
    demo: false,
  }
}

export const mockNeedToRow = (need: Need, db: MockDb): MakeListRow => {
  const stage = computeStage(need.id, db)
  const action = nextAction(need.id, db)
  const thread = need.chatId ? db.threads[need.chatId] : undefined
  const delivered = action.disabled || need.archived === true

  return {
    id: need.id,
    name: need.name,
    stageLabel: stageLabel(stage),
    nextLabel: delivered ? DELIVERED_LABEL : action.label,
    stage,
    delivered,
    archived: need.archived === true,
    sourceTitle: thread ? thread.title : null,
    updatedAt: need.updated,
    deletable: false,
    demo: true,
  }
}

export const mergeMakeListRows = (
  apiItems: NeedApi[],
  mockRows: MakeListRow[],
  options: MergeMakeListOptions
): MakeListRow[] => {
  const apiIds = new Set(apiItems.map((item) => item.id))
  const rows = [
    ...apiItems.map(apiNeedToRow),
    ...mockRows.filter((row) => !apiIds.has(row.id)),
  ]
  return options.includeArchived ? rows : rows.filter((row) => !row.archived)
}

/** API timestamps are ISO strings; mock rows already carry display text. */
export const formatRowUpdatedAt = (row: MakeListRow): string => {
  if (row.demo) return row.updatedAt
  const date = new Date(row.updatedAt)
  return Number.isNaN(date.getTime())
    ? row.updatedAt
    : date.toLocaleDateString("zh-CN")
}
