import { apiFetch } from "@/lib/api"
import type {
  DecisionApi,
  NeedApi,
  NeedMessageListResponse,
  NeedMessagePostBody,
} from "./types"

export const getNeed = (id: string) =>
  apiFetch<NeedApi>(`/api/v1/needs/${encodeURIComponent(id)}`)

export const getNeedDecision = (needId: string) =>
  apiFetch<DecisionApi>(
    `/api/v1/needs/${encodeURIComponent(needId)}/decision`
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
