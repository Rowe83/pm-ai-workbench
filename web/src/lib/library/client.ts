import { apiFetch } from "@/lib/api"
import type {
  Citation,
  ConnectorStatus,
  CreateLibraryItemInput,
  DesignSystem,
  LibraryApiItem,
  LibraryItemList,
  LibraryNav,
  RecalcRefsResult,
} from "./types"

export const fetchLibraryNav = () =>
  apiFetch<LibraryNav>("/api/v1/library/nav")

export const fetchLibraryItems = (params: {
  kb?: string
  type?: string
  q?: string
  page?: number
  page_size?: number
}) => {
  const query = new URLSearchParams()
  if (params.kb) query.set("kb", params.kb)
  if (params.type) query.set("type", params.type)
  if (params.q) query.set("q", params.q)
  query.set("page", String(params.page ?? 1))
  query.set("page_size", String(params.page_size ?? 100))
  return apiFetch<LibraryItemList>(`/api/v1/library/items?${query.toString()}`)
}

export const createLibraryItem = (payload: CreateLibraryItemInput) =>
  apiFetch<LibraryApiItem>("/api/v1/library/items", {
    method: "POST",
    body: JSON.stringify({
      title: payload.title,
      type: payload.type,
      biz_code: payload.biz_code,
      snippet: payload.snippet ?? "",
      body_text: payload.body_text,
      level: payload.level ?? "L2",
      source_kind: payload.source_kind ?? "upload",
      scope: payload.scope ?? "biz",
      status: "published",
    }),
  })

export const uploadLibraryItem = (form: FormData) =>
  apiFetch<LibraryApiItem>("/api/v1/library/items/upload", {
    method: "POST",
    body: form,
  })

export const fetchCitations = (itemId: string) =>
  apiFetch<Citation[]>(`/api/v1/library/items/${itemId}/citations`)

export const recalcItemRefs = (itemId: string) =>
  apiFetch<RecalcRefsResult>(`/api/v1/library/items/${itemId}/recalc-refs`, {
    method: "POST",
  })

export const fetchDesignSystem = () =>
  apiFetch<DesignSystem>("/api/v1/library/design-system")

export const fetchConnectorStatus = () =>
  apiFetch<ConnectorStatus>("/api/v1/library/connector-status")
