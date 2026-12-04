import type { DocGap, DocMessageMeta } from "./types"

const GAP_LABELS: Record<string, string> = {
  MISSING_ACCEPTANCE: "缺验收标准",
  UNCLEAR_SCOPE: "范围不清",
  NO_DECISION_LINK: "未关联结论",
  GENERATION_FAILED: "缺口检测失败",
}

const DOC_ERROR_MESSAGES: Record<string, string> = {
  PROTO_NOT_FINAL: "原型未定稿，请先定稿后再出文档",
  PROTO_NOT_FOUND: "原型不存在",
  NEED_NOT_FOUND: "需求不存在",
  DOC_GENERATION_FAILED: "文档生成失败，请稍后重试",
  NETWORK: "网络异常，请检查连接后重试",
  STREAM_INCOMPLETE: "文档流意外中断，请重试",
  HTTP_ERROR: "请求失败，请稍后重试",
}

export const gapLabel = (code: string): string => GAP_LABELS[code] ?? code

export const docErrorMessage = (code: string, fallback?: string): string =>
  DOC_ERROR_MESSAGES[code] ?? fallback ?? code

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

export const isDocGap = (value: unknown): value is DocGap =>
  isRecord(value) &&
  typeof value.code === "string" &&
  typeof value.message === "string"

export const readDocGaps = (value: unknown): DocGap[] =>
  Array.isArray(value) ? value.filter(isDocGap) : []

/** Narrow persisted NeedMessage.meta; null when it is not a gen_doc payload. */
const readStringList = (value: unknown): string[] =>
  Array.isArray(value)
    ? value.filter((entry): entry is string => typeof entry === "string")
    : []

export const readDocMessageMeta = (meta: unknown): DocMessageMeta | null => {
  if (!isRecord(meta) || meta.command !== "gen_doc") return null
  const draftVersion =
    typeof meta.draft_version === "number"
      ? meta.draft_version
      : typeof meta.version === "number"
        ? meta.version
        : 0
  const protoVersion =
    typeof meta.proto_version === "number" ? meta.proto_version : undefined
  return {
    command: "gen_doc",
    gaps: readDocGaps(meta.gaps),
    draft_version: draftVersion,
    proto_version: protoVersion,
    structure_warnings: readStringList(meta.structure_warnings),
  }
}
