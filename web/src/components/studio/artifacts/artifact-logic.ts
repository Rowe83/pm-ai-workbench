import type {
  ArtifactDetail,
  ArtifactRef,
  JobView,
} from "@/lib/studio/generated"

export type ArtifactKind = ArtifactRef["kind"]
export type ArtifactMode = "author" | "reader"

const KIND_LABELS: Record<ArtifactKind, string> = {
  prototype: "交互原型",
  document: "需求规格说明书",
}

export const kindLabel = (kind: ArtifactKind): string => KIND_LABELS[kind]

export const refLabel = (ref: ArtifactRef): string =>
  `${kindLabel(ref.kind)} V${ref.version}`

export const kindsAvailable = (refs: ArtifactRef[]): ArtifactKind[] => {
  const order: ArtifactKind[] = ["prototype", "document"]
  return order.filter((kind) => refs.some((ref) => ref.kind === kind))
}

export const versionOptions = (
  refs: ArtifactRef[],
  kind: ArtifactKind
): ArtifactRef[] => {
  const seen = new Set<string>()
  return refs
    .filter((ref) => {
      if (ref.kind !== kind || seen.has(ref.artifactId)) return false
      seen.add(ref.artifactId)
      return true
    })
    .sort((a, b) => a.version - b.version)
}

export const latestRefForKind = (
  refs: ArtifactRef[],
  kind: ArtifactKind
): ArtifactRef | null => {
  const options = versionOptions(refs, kind)
  return options.length > 0 ? options[options.length - 1] : null
}

export const findRefById = (
  refs: ArtifactRef[],
  artifactId: string | null | undefined
): ArtifactRef | null => {
  if (!artifactId) return null
  return refs.find((ref) => ref.artifactId === artifactId) ?? null
}

export const nextArtifactForKind = (
  refs: ArtifactRef[],
  currentKind: ArtifactKind,
  targetKind: ArtifactKind
): ArtifactRef | null => {
  if (currentKind === targetKind) {
    return latestRefForKind(refs, targetKind)
  }
  return latestRefForKind(refs, targetKind)
}

export const isEditable = (
  mode: ArtifactMode,
  ref: ArtifactRef | null
): boolean => mode === "author" && ref !== null && ref.kind === "document"

export const shouldForkSave = (
  ref: ArtifactRef,
  visibleRefs: ArtifactRef[]
): boolean => {
  const latest = latestRefForKind(visibleRefs, ref.kind)
  if (!latest) return false
  return ref.version < latest.version
}

export type SwitchEvaluation =
  | { action: "select"; targetRef: ArtifactRef }
  | { action: "confirm"; targetRef: ArtifactRef }

export const evaluateArtifactSwitch = (args: {
  selectedRef: ArtifactRef | null
  targetRef: ArtifactRef
  editing: boolean
  markdown: string
  savedMarkdown: string
}): SwitchEvaluation => {
  const { selectedRef, targetRef, editing, markdown, savedMarkdown } = args
  if (selectedRef?.artifactId === targetRef.artifactId) {
    return { action: "select", targetRef }
  }
  if (editing && markdown !== savedMarkdown) {
    return { action: "confirm", targetRef }
  }
  return { action: "select", targetRef }
}

export const isSafePreviewUrl = (url: string | null | undefined): boolean => {
  if (typeof url !== "string") return false
  const value = url.trim()
  if (!value) return false
  if (value.startsWith("//")) return false
  if (value.startsWith("/")) return true
  try {
    const parsed = new URL(value)
    return parsed.protocol === "http:" || parsed.protocol === "https:"
  } catch {
    return false
  }
}

export type PreviewBlockReason =
  | "not_prototype"
  | "detail_missing"
  | "preview_unavailable"
  | "preview_url_unsafe"

export const previewBlockReason = (
  ref: ArtifactRef | null,
  detail: ArtifactDetail | null | undefined,
  previewUrl: string | null | undefined
): PreviewBlockReason | null => {
  if (!ref || ref.kind !== "prototype") return "not_prototype"
  if (!detail) return "detail_missing"
  if (detail.previewAvailable === false) return "preview_unavailable"
  if (!isSafePreviewUrl(previewUrl)) return "preview_url_unsafe"
  return null
}

export const clampWidthPercent = (
  value: number,
  min = 32,
  max = 78
): number => {
  if (!Number.isFinite(value)) return 62
  return Math.min(max, Math.max(min, value))
}

export const widthPercentFromPointer = (args: {
  clientX: number
  containerLeft: number
  containerWidth: number
}): number | null => {
  const { clientX, containerLeft, containerWidth } = args
  if (!Number.isFinite(containerWidth) || containerWidth <= 0) return null
  const right = containerLeft + containerWidth
  return clampWidthPercent(((right - clientX) / containerWidth) * 100)
}

export const nudgeWidth = (
  current: number,
  delta: number,
  min = 32,
  max = 78
): number => clampWidthPercent(current + delta, min, max)

export const isJobActive = (job: JobView | null | undefined): boolean => {
  if (!job) return false
  return (
    job.status === "queued" ||
    job.status === "running" ||
    job.status === "canceling" ||
    job.status === "reconciling"
  )
}

const STATUS_LABELS: Record<JobView["status"], string> = {
  queued: "排队中",
  running: "生成中",
  canceling: "正在停止",
  reconciling: "正在核对",
  succeeded: "已完成",
  failed: "失败",
  partial: "部分完成",
  needs_input: "需要确认",
  canceled: "已取消",
}

export const statusLabel = (status: JobView["status"]): string =>
  STATUS_LABELS[status] ?? status

const STEP_KIND_LABELS: Record<string, string> = {
  discuss: "讨论",
  bind: "关联需求",
  prototype: "绘制原型",
  document: "编写文档",
  propose: "发起评审",
  withdraw_proposal: "取消提议",
}

export const stepKindLabel = (kind: string): string =>
  STEP_KIND_LABELS[kind] ?? kind

export type SaveErrorView = {
  code: string
  message: string
  retryable: boolean
  currentRevision: number | null
}

const CONFLICT_CODES = new Set([
  "REVISION_CONFLICT",
  "BASE_MISMATCH",
  "JOB_ACTIVE",
])

export const isConflictCode = (code: string): boolean =>
  CONFLICT_CODES.has(code)

export const normalizeSaveError = (error: unknown): SaveErrorView => {
  if (typeof error === "object" && error !== null) {
    const raw = error as {
      code?: unknown
      message?: unknown
      retryable?: unknown
      currentRevision?: unknown
    }
    if (typeof raw.code === "string") {
      const currentRevision =
        typeof raw.currentRevision === "number" ? raw.currentRevision : null
      return {
        code: raw.code,
        message: typeof raw.message === "string" && raw.message ? raw.message : raw.code,
        retryable: raw.retryable === true,
        currentRevision,
      }
    }
    if (error instanceof Error) {
      return {
        code: "UNKNOWN",
        message: error.message || "保存失败",
        retryable: true,
        currentRevision: null,
      }
    }
  }
  return {
    code: "UNKNOWN",
    message: typeof error === "string" && error ? error : "保存失败",
    retryable: true,
    currentRevision: null,
  }
}
