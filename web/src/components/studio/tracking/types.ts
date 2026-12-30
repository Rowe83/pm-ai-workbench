import type { ReactNode } from "react"
import type {
  ArtifactDetail,
  ArtifactRef,
  NeedDetail,
  NeedRow,
  Page,
  ResumeResult,
} from "@/lib/studio/generated"
import type {
  ConversationLocation,
  NeedsListParams,
  NeedsQuery,
} from "@/components/studio/tracking/tracking-logic"

export type StudioErrorLike = {
  code?: string
  message: string
}

export type NeedsService = {
  listNeeds(params: NeedsListParams): Promise<Page<NeedRow>>
}

export type DetailService = {
  getNeed(needId: string): Promise<NeedDetail>
  resume?(needId: string): Promise<ResumeResult>
}

export type NeedLocation = {
  threadId?: string | null
  messageId?: string | null
  artifactId?: string | null
  anchor?: string | null
}

export type StudioNeedsProps = {
  page?: Page<NeedRow> | null
  initialQuery?: Partial<NeedsQuery> | null
  loading?: boolean
  error?: StudioErrorLike | null
  timeZone?: string
  service?: NeedsService | null
  syncUrl?: boolean
  onQueryChange?: (query: NeedsQuery) => void
  onOpenNeed?: (needId: string) => void
  onOpenPending?: () => void
  onRetry?: () => void
  onLoadMore?: () => void
  className?: string
}

export type ReaderArtifactsSlot = {
  mode: "reader"
  needId: string
  selectedRef: ArtifactRef
  visibleRefs: ArtifactRef[]
  onSelect: (ref: ArtifactRef) => void
  onClose: () => void
  onStop?: () => void
  artifactDetail?: ArtifactDetail | null
  previewUrl?: string | null
  detailLoading?: boolean
  detailError?: StudioErrorLike | null
  onRetry?: () => void
}

export type StudioNeedDetailProps = {
  needId: string
  detail?: NeedDetail | null
  initialLocation?: NeedLocation | null
  loading?: boolean
  error?: StudioErrorLike | null
  timeZone?: string
  service?: DetailService | null
  onBack?: () => void
  onRetry?: () => void
  onContinueDiscussion?: (
    needId: string
  ) => Promise<ResumeResult | void> | ResumeResult | void
  onOpenConversation?: (location: ConversationLocation) => void
  onLocateSource?: (source: { threadId: string; messageId: string }) => void
  onStopArtifact?: () => void
  renderArtifacts?: (slot: ReaderArtifactsSlot) => ReactNode
  artifactDetail?: ArtifactDetail | null
  previewUrl?: string | null
  artifactDetailLoading?: boolean
  artifactDetailError?: StudioErrorLike | null
  onRetryArtifact?: () => void
  className?: string
}
