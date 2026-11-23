import { ApiError } from "@/lib/api"

export const defaultNeedTitle = (threadTitle: string) =>
  threadTitle.replace(/[？?]$/, "").trim() || "未命名需求"

export const attachErrorMessage = (error: unknown): string => {
  if (!(error instanceof ApiError)) return "请稍后重试"
  if (error.detail === "NO_PICKED") return "请先收进至少一个挑点"
  if (error.detail === "ALREADY_ATTACHED") return "该对话已挂过需求"
  if (error.detail === "BIZ_CODE_REQUIRED") return "请选择业务线"
  if (error.detail === "UNKNOWN_BIZ_CODE") return "业务线不存在或已停用"
  return error.detail
}
