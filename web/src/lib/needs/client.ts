import { apiFetch } from "@/lib/api"
import type { DecisionApi, NeedApi } from "./types"

export const getNeed = (id: string) =>
  apiFetch<NeedApi>(`/api/v1/needs/${encodeURIComponent(id)}`)

export const getNeedDecision = (needId: string) =>
  apiFetch<DecisionApi>(
    `/api/v1/needs/${encodeURIComponent(needId)}/decision`
  )
