import { apiFetch } from "@/lib/api"
import type {
  DecisionApi,
  NeedApi,
  NeedLibraryRefList,
  NeedListApi,
  NeedMessageListResponse,
  NeedMessagePostBody,
  ProtoFinalizeOut,
  ProtoGenerateOut,
  ProtoNlPatchBody,
  ProtoNlPatchOut,
  ProtoOut,
  ProtoTreePatchBody,
  ProtoUndoOut,
} from "./types"
import type { ProtoDocument } from "@/lib/proto/types"
import type { PreflightResult } from "@/lib/proto/preflight"

export const listNeeds = (options?: { archived?: boolean }) => {
  const archived = options?.archived
  const query = archived === undefined ? "" : `?archived=${archived}`
  return apiFetch<NeedListApi>(`/api/v1/needs${query}`)
}

export const getNeed = (id: string) =>
  apiFetch<NeedApi>(`/api/v1/needs/${encodeURIComponent(id)}`)

export const deleteNeed = (id: string) =>
  apiFetch<void>(`/api/v1/needs/${encodeURIComponent(id)}`, {
    method: "DELETE",
  })

export const getNeedDecision = (needId: string) =>
  apiFetch<DecisionApi>(
    `/api/v1/needs/${encodeURIComponent(needId)}/decision`
  )

export const listNeedLibraryRefs = (needId: string) =>
  apiFetch<NeedLibraryRefList>(
    `/api/v1/needs/${encodeURIComponent(needId)}/library-refs`
  )

export const listNeedMessages = (needId: string) =>
  apiFetch<NeedMessageListResponse>(
    `/api/v1/needs/${encodeURIComponent(needId)}/messages`
  )

export const postNeedMessage = (
  needId: string,
  body: NeedMessagePostBody
) =>
  apiFetch<NeedMessageListResponse>(
    `/api/v1/needs/${encodeURIComponent(needId)}/messages`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }
  )

export const generateProto = (
  needId: string,
  opts?: { layoutIntent?: "h5" | "admin" }
) =>
  apiFetch<ProtoGenerateOut>(
    `/api/v1/needs/${encodeURIComponent(needId)}/proto/generate`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        opts?.layoutIntent ? { layoutIntent: opts.layoutIntent } : {}
      ),
    }
  )

export const getProto = (needId: string) =>
  apiFetch<ProtoOut>(`/api/v1/needs/${encodeURIComponent(needId)}/proto`)

export const patchProto = (needId: string, document: ProtoDocument) =>
  apiFetch<ProtoOut>(`/api/v1/needs/${encodeURIComponent(needId)}/proto`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ document }),
  })

export const getProtoPreflight = (needId: string) =>
  apiFetch<PreflightResult>(
    `/api/v1/needs/${encodeURIComponent(needId)}/proto/preflight`
  )

export const finalizeProtoApi = (needId: string) =>
  apiFetch<ProtoFinalizeOut>(
    `/api/v1/needs/${encodeURIComponent(needId)}/proto/finalize`,
    { method: "POST" }
  )

export const patchProtoNl = (needId: string, body: ProtoNlPatchBody) =>
  apiFetch<ProtoNlPatchOut>(
    `/api/v1/needs/${encodeURIComponent(needId)}/proto/patch`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }
  )

export const treePatchProto = (needId: string, body: ProtoTreePatchBody) =>
  apiFetch<ProtoNlPatchOut>(
    `/api/v1/needs/${encodeURIComponent(needId)}/proto/tree-patch`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }
  )

export const undoProto = (needId: string) =>
  apiFetch<ProtoUndoOut>(
    `/api/v1/needs/${encodeURIComponent(needId)}/proto/undo`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    }
  )
