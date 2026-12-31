import type {
  ArtifactRef,
  ExternalLink,
  History,
  NeedDetail,
  NeedRow,
  ResumeResult,
} from "@/lib/studio/generated"
import { refLabel } from "@/components/studio/artifacts/artifact-logic"

export type NeedsScope = "tracked" | "drafts"
export type NeedsStage =
  | "review"
  | "developing"
  | "testing"
  | "released"
  | "unknown"
export type NeedsTab =
  | "all"
  | "drafts"
  | "review"
  | "developing"
  | "testing"
  | "released"

export type NeedsQuery = {
  scope: NeedsScope
  stage: NeedsStage | null
  q: string
  bizCode: string | null
  cursor: string | null
}

export type NeedsListParams = {
  scope: NeedsScope
  stage?: NeedsStage
  q?: string
  bizCode?: string
  cursor?: string
}

export const NEEDS_TABS: { tab: NeedsTab; label: string }[] = [
  { tab: "all", label: "全部" },
  { tab: "drafts", label: "草稿" },
  { tab: "review", label: "待评审" },
  { tab: "developing", label: "研发中" },
  { tab: "testing", label: "测试中" },
  { tab: "released", label: "已上线" },
]

const STAGES: NeedsStage[] = [
  "review",
  "developing",
  "testing",
  "released",
  "unknown",
]

const isNeedsStage = (value: string): value is NeedsStage =>
  (STAGES as string[]).includes(value)

export const normalizeNeedsQuery = (
  input?: Partial<NeedsQuery> | null
): NeedsQuery => {
  const scope: NeedsScope = input?.scope === "drafts" ? "drafts" : "tracked"
  const rawStage = input?.stage ?? null
  const stage =
    scope === "tracked" && rawStage && isNeedsStage(rawStage) ? rawStage : null
  const q = typeof input?.q === "string" ? input.q.trim() : ""
  const bizCode =
    typeof input?.bizCode === "string" && input.bizCode.trim()
      ? input.bizCode.trim()
      : null
  const cursor =
    typeof input?.cursor === "string" && input.cursor.trim()
      ? input.cursor
      : null
  return { scope, stage, q, bizCode, cursor }
}

export const needsQueryForInitial = (
  input?: Partial<NeedsQuery> | null
): NeedsQuery => normalizeNeedsQuery(input)

export const applyTab = (query: NeedsQuery, tab: NeedsTab): NeedsQuery => {
  if (tab === "drafts") {
    return { ...query, scope: "drafts", stage: null, cursor: null }
  }
  return {
    ...query,
    scope: "tracked",
    stage: tab === "all" ? null : tab,
    cursor: null,
  }
}

export const tabForNeedsQuery = (query: NeedsQuery): NeedsTab => {
  if (query.scope === "drafts") return "drafts"
  if (!query.stage || query.stage === "unknown") return "all"
  return query.stage
}

export const buildNeedsListParams = (
  query: NeedsQuery
): NeedsListParams => {
  const normalized = normalizeNeedsQuery(query)
  const params: NeedsListParams = { scope: normalized.scope }
  if (normalized.scope === "tracked" && normalized.stage) {
    params.stage = normalized.stage
  }
  params.q = normalized.q || undefined
  params.bizCode = normalized.bizCode ?? undefined
  params.cursor = normalized.cursor ?? undefined
  return params
}

export const parseNeedsSearch = (search: string): NeedsQuery => {
  const params = new URLSearchParams(search)
  const scope = params.get("scope") === "drafts" ? "drafts" : "tracked"
  const rawStage = params.get("stage")
  const stage =
    scope === "tracked" && rawStage && isNeedsStage(rawStage) ? rawStage : null
  return normalizeNeedsQuery({
    scope,
    stage,
    q: params.get("q") ?? "",
    bizCode: params.get("biz") ?? params.get("bizCode") ?? null,
    cursor: params.get("cursor"),
  })
}

export const serializeNeedsSearch = (query: NeedsQuery): string => {
  const normalized = normalizeNeedsQuery(query)
  const params = new URLSearchParams()
  if (normalized.scope === "drafts") params.set("scope", "drafts")
  if (normalized.scope === "tracked" && normalized.stage) {
    params.set("stage", normalized.stage)
  }
  if (normalized.q) params.set("q", normalized.q)
  if (normalized.bizCode) params.set("biz", normalized.bizCode)
  if (normalized.cursor) params.set("cursor", normalized.cursor)
  return params.toString()
}

const STAGE_LABELS: Record<NeedRow["stage"], string> = {
  draft: "草稿",
  review: "待评审",
  developing: "研发中",
  testing: "测试中",
  released: "已上线",
  unknown: "未同步",
}

export const stageLabel = (
  stage: NeedRow["stage"],
  stageSource?: string | null
): string => {
  if (stage === "unknown") return "未同步"
  if (!stageSource || !stageSource.trim()) return "未同步"
  return STAGE_LABELS[stage] ?? "未同步"
}

const PROGRESS_LABELS = ["草稿", "待评审", "研发中", "测试中", "已上线"]
const PROGRESS_INDEX: Record<NeedRow["stage"], number> = {
  draft: 0,
  review: 1,
  developing: 2,
  testing: 3,
  released: 4,
  unknown: -1,
}

export const progressSteps = (
  stage: NeedRow["stage"],
  stageSource?: string | null
): { label: string; done: boolean }[] => {
  const unknown =
    stage === "unknown" || !stageSource || !stageSource.trim()
  const current = unknown ? -1 : PROGRESS_INDEX[stage]
  return PROGRESS_LABELS.map((label, index) => ({
    label,
    done: current >= 0 && index <= current,
  }))
}

export const formatUpdatedAt = (
  iso: string,
  timeZone?: string
): string => {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ""
  try {
    return new Intl.DateTimeFormat("zh-CN", {
      timeZone: timeZone || undefined,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(date)
  } catch {
    return date.toISOString()
  }
}

const dedupeRefs = (refs: (ArtifactRef | null | undefined)[]): ArtifactRef[] => {
  const seen = new Set<string>()
  const result: ArtifactRef[] = []
  for (const ref of refs) {
    if (!ref || seen.has(ref.artifactId)) continue
    seen.add(ref.artifactId)
    result.push(ref)
  }
  return result
}

const sortByKind = (refs: ArtifactRef[]): ArtifactRef[] =>
  [...refs].sort((a, b) => {
    const order = { prototype: 0, document: 1 }
    return order[a.kind] - order[b.kind]
  })

export const selectReaderRefs = (detail: NeedDetail): ArtifactRef[] => {
  const display = detail.displayRefs ?? []
  const heads = detail.heads ?? {}
  if (detail.review) {
    const ids = [detail.review.protoId, detail.review.docId].filter(
      (id): id is string => typeof id === "string" && id.length > 0
    )
    if (ids.length === 0) return []
    const candidates = dedupeRefs([...display, heads.prototype, heads.document])
    return ids
      .map((id) => candidates.find((ref) => ref.artifactId === id))
      .filter((ref): ref is ArtifactRef => Boolean(ref))
  }
  return sortByKind(dedupeRefs(display))
}

export const defaultSelectedRef = (
  refs: ArtifactRef[],
  location?: { artifactId?: string | null } | null
): ArtifactRef | null => {
  const id = location?.artifactId
  if (!id) return null
  return refs.find((ref) => ref.artifactId === id) ?? null
}

export const draftNoticeText = (detail: NeedDetail): string | null => {
  if (!detail.hasNewDraft) return null
  if (detail.review) return "有新版草稿，以下保留评审时的内容。"
  return "有新版草稿，当前展示草稿内容。"
}

export const isLinkSafeUrl = (url: string | null | undefined): boolean => {
  if (typeof url !== "string") return false
  const value = url.trim()
  if (!value) return false
  try {
    const parsed = new URL(value)
    return parsed.protocol === "http:" || parsed.protocol === "https:"
  } catch {
    return false
  }
}

export const visibleLinks = (
  links: ExternalLink[] | undefined
): ExternalLink[] =>
  (links ?? []).filter(
    (link) => link.title.trim().length > 0 && isLinkSafeUrl(link.url)
  )

const LINK_TYPE_LABELS: Record<ExternalLink["type"], string> = {
  prototype: "原型",
  document: "文档",
  lanhu: "蓝湖",
  gitlab: "GitLab",
}

export const linkTypeLabel = (type: ExternalLink["type"]): string =>
  LINK_TYPE_LABELS[type] ?? type

const HISTORY_ACTION_LABELS: Record<string, string> = {
  need_created: "创建需求",
  draft_created: "创建草稿",
  artifact_created: "生成成果",
  document_saved: "保存文档",
  proposal_created: "发起评审",
  proposal_withdrawn: "取消提议",
  review_confirmed: "确认评审",
  need_bound: "关联需求",
  "need.bound": "建立需求草稿",
  "context.updated": "更新业务规则",
  "review.confirmed": "确认评审版本",
  "review.withdrawn": "撤回评审提议",
  "document.saved": "保存文档",
}

export const historyActionLabel = (action: string): string =>
  HISTORY_ACTION_LABELS[action] ?? action

export const resolveHistoryRefs = (
  item: History,
  refs: ArtifactRef[]
): { id: string; label: string }[] => {
  const seen = new Set<string>()
  const result: { id: string; label: string }[] = []
  for (const id of [...(item.beforeRefs ?? []), ...(item.afterRefs ?? [])]) {
    if (seen.has(id)) continue
    seen.add(id)
    const ref = refs.find((candidate) => candidate.artifactId === id)
    result.push({
      id,
      label: ref ? refLabel(ref) : "关联版本已不可用",
    })
  }
  return result
}

export const locateSource = (
  item: History
): { threadId: string; messageId: string } | null => {
  if (!item.threadId || !item.messageId) return null
  return { threadId: item.threadId, messageId: item.messageId }
}

export const isHistoryLocated = (
  item: History,
  location?: { threadId?: string | null; messageId?: string | null } | null
): boolean => {
  if (!location?.threadId || !location?.messageId) return false
  return (
    item.threadId === location.threadId &&
    item.messageId === location.messageId
  )
}

const LEGACY_ANCHORS: Record<string, string> = {
  decision: "overview",
  evidence: "artifacts",
  progress: "timeline",
  ui: "artifacts",
  doc: "artifacts",
}

const SECTION_IDS = new Set([
  "overview",
  "rules",
  "artifacts",
  "timeline",
  "links",
  "next-action",
  "next-step",
])

export const resolveAnchorId = (
  anchor?: string | null
): string | null => {
  if (!anchor) return null
  const normalized = LEGACY_ANCHORS[anchor] ?? anchor
  return SECTION_IDS.has(normalized) ? normalized : null
}

export const resumeAvailability = (
  detail: NeedDetail
): { allowed: boolean; reason: string | null } => {
  if (detail.resumeAllowed === true) return { allowed: true, reason: null }
  return {
    allowed: false,
    reason: "没有可访问的历史会话或讨论权限，暂时无法继续讨论。",
  }
}

export const formatResumeError = (error: unknown): string => {
  if (typeof error === "object" && error !== null) {
    const message = (error as { message?: unknown }).message
    if (typeof message === "string" && message.trim()) return message
    if (error instanceof Error && error.message) return error.message
  }
  if (typeof error === "string" && error.trim()) return error
  return "继续讨论失败，请稍后重试。"
}

export const filterRowsForScope = (
  rows: NeedRow[],
  scope: NeedsScope
): NeedRow[] =>
  rows.filter((row) =>
    scope === "drafts" ? row.stage === "draft" : row.stage !== "draft"
  )

export type ConversationLocation = {
  threadId: string
  messageId?: string | null
  artifactId?: string | null
}

export const runContinueDiscussion = async ({
  needId,
  onContinueDiscussion,
  onOpenConversation,
}: {
  needId: string
  onContinueDiscussion: (needId: string) => Promise<ResumeResult | void> | ResumeResult | void
  onOpenConversation?: (location: ConversationLocation) => void
}): Promise<{ ok: true } | { ok: false; message: string }> => {
  try {
    const result = await onContinueDiscussion(needId)
    if (result && typeof result.threadId === "string" && result.threadId) {
      onOpenConversation?.({
        threadId: result.threadId,
        messageId: result.messageId ?? null,
        artifactId: result.artifactId ?? null,
      })
    }
    return { ok: true }
  } catch (error) {
    return { ok: false, message: formatResumeError(error) }
  }
}
