import { apiFetch } from "@/lib/api"
import type {
  CreateThreadInput,
  PatchThreadInput,
  ThreadDetail,
  ThreadList,
  ThreadSummary,
} from "./types"

export const listThreads = () => apiFetch<ThreadList>("/api/v1/threads")

export const createThread = (input: CreateThreadInput = {}) =>
  apiFetch<ThreadDetail>("/api/v1/threads", {
    method: "POST",
    body: JSON.stringify(input),
  })

export const getThread = (id: string) =>
  apiFetch<ThreadDetail>(`/api/v1/threads/${encodeURIComponent(id)}`)

export const patchThread = (id: string, patch: PatchThreadInput) =>
  apiFetch<ThreadSummary>(`/api/v1/threads/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(patch),
  })

export const postThreadMessage = (id: string, content: string) =>
  apiFetch<ThreadDetail>(
    `/api/v1/threads/${encodeURIComponent(id)}/messages`,
    {
      method: "POST",
      body: JSON.stringify({ content }),
    }
  )
