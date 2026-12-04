export type LibraryNavBiz = {
  code: string
  name: string
  count: number
}

export type LibraryNavCommon = {
  code: string
  name: string
  count: number
}

export type LibraryNav = {
  all_count: number
  biz: LibraryNavBiz[]
  common: LibraryNavCommon[]
}

export type LibraryApiItem = {
  id: string
  kind: string
  need_id: string | null
  biz_line_id: string | null
  biz_code: string | null
  biz_name: string | null
  scope: string
  public_space: string | null
  type: string
  title: string
  source_kind: string
  source_uri: string | null
  level: string
  status: string
  snippet: string
  keywords?: string[]
  stale: boolean
  stale_note: string | null
  ref_count: number
  created_at: string
  updated_at: string
  body_text?: string | null
  archived_at?: string | null
}

export type LibraryItemList = {
  items: LibraryApiItem[]
  total: number
  page: number
  page_size: number
}

export type Citation = {
  id: string
  library_item_id: string
  consumer_type: string
  consumer_id: string
  created_at: string
}

export type RecalcRefsResult = {
  id: string
  ref_count: number
  stale: boolean
  stale_note: string | null
}

export type DesignSystem = {
  id: string
  name: string
  version: string
  source: string
  owner: string
  updated_at: string
  sync: string
  colors: { name: string; value: string }[]
  fonts: { name: string; value: string }[]
  tokens: { key: string; value: string }[]
  components: string[]
  rules: string[]
  usage: { needs: number; protos: number }
}

export type ConnectorStatus = {
  name: string
  status: string
  ok: boolean
  detail: string
  last_sync: string
  interval: string
  scope: string
}

export type BizLine = {
  id: string
  code: string
  name: string
  description: string | null
  status: string
  kind: string
  sort_order: number
}

export type RetrieveHit = {
  id: string
  title: string
  snippet: string
  level: string
  biz_line_id: string | null
  scope: string
  type: string
  chunk_id?: string | null
  chunk_content?: string | null
  heading_path?: string[] | null
  score?: number | null
  keywords?: string[]
}

export type RetrieveResponse = {
  hits: RetrieveHit[]
  biz_line_id: string
  mode: string
  degraded?: string | null
}

export type LibraryViewItem = {
  id: string
  kind: "item" | "need"
  needId?: string
  biz: string
  bizName: string
  type: string
  title: string
  src: string
  time: string
  level: string
  snip: string
  keywords?: string[]
  refs: number
  stale: boolean
  staleNote?: string
  sourceUri?: string
  hitSnippet?: string
}

export type CreateLibraryItemInput = {
  title: string
  type: string
  biz_code: string
  snippet?: string
  body_text?: string
  level?: string
  source_kind?: string
  scope?: string
}
