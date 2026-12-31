import type { ReactNode } from "react"
import type {
  ArtifactDetail,
  ArtifactRef,
  BizLine,
  Command,
  ConfirmReview,
  JobView,
  Message,
  Proposal,
  Receipt,
  ReviewResult,
  ThreadSummary,
  ThreadView,
  WithdrawProposal,
} from "@/lib/studio/generated"
import type { StudioErrorLike } from "@/components/studio/tracking/types"
import type { ArtifactSaveInput } from "@/components/studio/artifacts/types"

export type ConversationService = {
  submit(command: Command): Promise<Receipt> | Receipt
  stop(job: JobView): Promise<void> | void
  retry(job: JobView, stepId: string): Promise<Receipt> | Receipt
  withdrawProposal?(
    proposal: WithdrawProposal
  ): Promise<Receipt> | Receipt
  confirmReview?(input: {
    needId: string
    body: ConfirmReview
  }): Promise<ReviewResult> | ReviewResult
}

export type ConversationArtifactsSlot = {
  mode: "author"
  needId: string
  selectedRef: ArtifactRef | null
  visibleRefs: ArtifactRef[]
  job: JobView | null
  onSelect: (ref: ArtifactRef) => void
  onClose: () => void
  onStop: () => void
  onSave: ((input: ArtifactSaveInput) => Promise<void> | void) | undefined
  onDirtyChange: ((dirty: boolean) => void) | undefined
  artifactDetail: ArtifactDetail | null
  previewUrl: string | null
  detailLoading: boolean
  detailError: StudioErrorLike | null
  onRetry: (() => void) | undefined
  revision: number
}

export type ConversationArtifacts = {
  selectedRef?: ArtifactRef | null
  onSelectChange?: (ref: ArtifactRef | null) => void
  artifactDetail?: ArtifactDetail | null
  artifactLoading?: boolean
  artifactError?: StudioErrorLike | null
  previewUrl?: string | null
  onRetryArtifact?: () => void
  onSaveDocument?: (input: ArtifactSaveInput) => Promise<void> | void
  revision?: number
  render?: (slot: ConversationArtifactsSlot) => ReactNode
}

export type ConversationViewLocation = {
  artifactId?: string | null
  messageId?: string | null
}

export type StudioConversationProps = {
  threadId?: string | null
  thread?: ThreadView | null
  jobs?: JobView[] | null
  loading?: boolean
  error?: StudioErrorLike | null
  onReload?: () => void
  now?: string | null
  timeZone?: string
  service?: ConversationService | null
  draft?: string
  onDraftChange?: (value: string) => void
  suggestions?: string[] | null
  bizLines?: BizLine[] | null
  bizCode?: string | null
  onBizChange?: (code: string | null) => void
  recentThreads?: ThreadSummary[] | null
  recentLoading?: boolean
  onOpenThread?: (threadId: string) => void
  onNewThread?: () => void
  onThreadCreated?: (threadId: string) => void
  initialView?: ConversationViewLocation | null
  artifacts?: ConversationArtifacts | null
  className?: string
}

export type ConversationComposerProps = {
  value: string
  placeholder: string
  suggestions: string[]
  suggestionPlacement: "above" | "below"
  bizLines: BizLine[]
  bizCode: string | null
  submitting: boolean
  ariaLabel?: string
  onChange: (value: string) => void
  onSubmit: () => void
  onBizChange?: (code: string | null) => void
}

export type ConversationMessageViewProps = {
  message: Message
  located: boolean
  onOpenArtifact: (ref: ArtifactRef) => void
}

export type ConversationJobRowProps = {
  job: JobView
  queueText: string
  onWithdrawQueue: (job: JobView) => void
  onStop: (job: JobView) => void
  onRetry: (job: JobView) => void
  onDismiss: (job: JobView) => void
}

export type ConversationReviewProps = {
  thread: ThreadView
  proposal: Proposal
  now?: string | null
  busy: boolean
  error: string | null
  versionLabels: string[]
  onConfirm: (input: { needId: string; body: ConfirmReview }) => void
  onWithdraw: (proposal: Proposal) => void
  canConfirm: boolean
  canWithdraw: boolean
}

export type ConversationThreadsProps = {
  threads: ThreadSummary[]
  activeThreadId?: string | null
  loading?: boolean
  onOpenThread?: (threadId: string) => void
  onNewThread?: () => void
}
