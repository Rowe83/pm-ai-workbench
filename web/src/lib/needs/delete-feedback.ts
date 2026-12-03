import { ApiError } from "../api"

export const THREAD_ATTACHED_TEXT = "该会话已挂载需求，请先删除对应需求"

const DELETE_FAILED_TITLE = "删除失败"
const NOT_FOUND_TITLE = "已不存在"
const RETRY_LATER_TEXT = "请稍后重试"

export type NeedDeleteFeedback = {
  title: string
  description?: string
  shouldRefresh: boolean
}

export type ThreadDeleteFeedback = NeedDeleteFeedback & {
  kind: "info" | "error"
}

export const needDeleteFeedback = (error: unknown): NeedDeleteFeedback => {
  if (error instanceof ApiError && error.status === 404) {
    return { title: NOT_FOUND_TITLE, shouldRefresh: true }
  }
  if (error instanceof ApiError && error.detail) {
    return {
      title: DELETE_FAILED_TITLE,
      description: error.detail,
      shouldRefresh: false,
    }
  }
  return { title: DELETE_FAILED_TITLE, shouldRefresh: false }
}

export const threadDeleteFeedback = (error: unknown): ThreadDeleteFeedback => {
  if (error instanceof ApiError && error.status === 409) {
    return { title: THREAD_ATTACHED_TEXT, shouldRefresh: true, kind: "info" }
  }
  if (error instanceof ApiError && error.status === 404) {
    return { title: NOT_FOUND_TITLE, shouldRefresh: true, kind: "info" }
  }
  return {
    title: DELETE_FAILED_TITLE,
    description:
      error instanceof ApiError && error.detail ? error.detail : RETRY_LATER_TEXT,
    shouldRefresh: false,
    kind: "error",
  }
}
