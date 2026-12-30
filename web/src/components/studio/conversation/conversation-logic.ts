import type {
  ArtifactRef,
  Command,
  ConfirmReview,
  Heads,
  JobView,
  Message,
  Proposal,
  ThreadView,
  ViewRef,
  WithdrawProposal,
} from "@/lib/studio/generated"
import {
  isJobActive,
  refLabel,
  statusLabel,
  stepKindLabel,
} from "@/components/studio/artifacts/artifact-logic"

export const MAX_COMMAND_LENGTH = 8000

export type SubmitEvaluation =
  | { action: "submit"; command: Command; notice: string | null }
  | { action: "reject"; notice: string }
  | { action: "ignore"; notice: null }

export const shouldSubmitOnEnter = (args: {
  key: string
  shiftKey: boolean
  isComposing: boolean
}): boolean =>
  args.key === "Enter" && !args.shiftKey && !args.isComposing

export const evaluateSubmit = (args: {
  text: string
  commandId: string
  expectedRevision: number
  create: boolean
  bizCode?: string | null
  view?: ViewRef | null
  jobs: JobView[]
}): SubmitEvaluation => {
  const text = args.text.trim()
  if (!text) return { action: "ignore", notice: null }
  if (text.length > MAX_COMMAND_LENGTH) {
    return {
      action: "reject",
      notice: `内容太长，请分次说明（去空白后最多 ${MAX_COMMAND_LENGTH} 字）。`,
    }
  }
  if (args.jobs.some((job) => job.status === "queued")) {
    return {
      action: "reject",
      notice: "已有一条排队指令，请等待完成或撤回。",
    }
  }
  const executing = args.jobs.some(
    (job) =>
      job.status === "running" ||
      job.status === "canceling" ||
      job.status === "reconciling"
  )
  const queuePolicy = executing ? ("afterActive" as const) : undefined
  const command: Command = {
    commandId: args.commandId,
    create: args.create,
    text,
    bizCode: args.bizCode ?? undefined,
    expectedRevision: args.expectedRevision,
    view: args.view ?? null,
    chunkIds: [],
    ...(queuePolicy ? { queuePolicy } : {}),
  }
  return {
    action: "submit",
    command,
    notice: queuePolicy
      ? "已排队，将在当前任务完成后执行。"
      : null,
  }
}

export const isQueuedJob = (job: JobView): boolean => job.status === "queued"

export const isExecutingJob = (job: JobView): boolean =>
  job.status === "running" ||
  job.status === "canceling" ||
  job.status === "reconciling"

export const jobEndedAwaitingInput = (job: JobView): boolean =>
  job.status === "needs_input"

export const isRetryableJob = (job: JobView): boolean =>
  job.retryable === true &&
  (job.status === "failed" ||
    job.status === "partial" ||
    job.status === "canceled")

export type JobRowView =
  | { kind: "queued"; job: JobView }
  | { kind: "executing"; job: JobView }
  | { kind: "awaiting-input"; job: JobView }
  | { kind: "retryable"; job: JobView }
  | { kind: "ended"; job: JobView }

export const jobRowView = (job: JobView): JobRowView => {
  if (isQueuedJob(job)) return { kind: "queued", job }
  if (isExecutingJob(job)) return { kind: "executing", job }
  if (jobEndedAwaitingInput(job)) return { kind: "awaiting-input", job }
  if (isRetryableJob(job)) return { kind: "retryable", job }
  return { kind: "ended", job }
}

export const jobStatusText = (job: JobView): string => {
  const runningStep = job.steps?.find((step) => step.status === "running")
  if (runningStep) {
    return `${statusLabel(job.status)} · ${stepKindLabel(runningStep.kind)}`
  }
  return statusLabel(job.status)
}

export const queuedJobText = (
  thread: ThreadView | null,
  job: JobView
): string => {
  const message = thread?.messages?.find(
    (item) => item.jobId === job.jobId && item.role === "user"
  )
  return message?.content ?? ""
}

export const retryStepId = (job: JobView): string | null => {
  const failed =
    job.steps?.find((step) => step.status === "failed") ??
    job.steps?.find((step) => step.status === "canceled")
  if (failed) return failed.stepId
  return job.stepId ?? (job.retryable ? "execute" : null)
}

export const primaryJob = (jobs: JobView[]): JobView | null => {
  const active = jobs.filter(isJobActive)
  return (
    active.find(isExecutingJob) ?? active.find(isQueuedJob) ?? active[0] ?? null
  )
}

const KIND_ORDER: Record<ArtifactRef["kind"], number> = {
  prototype: 0,
  document: 1,
}

export const visibleArtifactRefs = (
  thread: ThreadView | null
): ArtifactRef[] => {
  const collected: ArtifactRef[] = []
  if (thread?.heads?.prototype) collected.push(thread.heads.prototype)
  if (thread?.heads?.document) collected.push(thread.heads.document)
  for (const message of thread?.messages ?? []) {
    for (const ref of message.artifactRefs ?? []) collected.push(ref)
  }
  const seen = new Set<string>()
  const deduped: ArtifactRef[] = []
  for (const ref of collected) {
    if (seen.has(ref.artifactId)) continue
    seen.add(ref.artifactId)
    deduped.push(ref)
  }
  return deduped.sort(
    (a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || a.version - b.version
  )
}

export const latestHeadRef = (heads?: Heads | null): ArtifactRef | null => {
  const proto = heads?.prototype ?? null
  const doc = heads?.document ?? null
  if (proto && doc) {
    return Date.parse(doc.createdAt) > Date.parse(proto.createdAt) ? doc : proto
  }
  return doc ?? proto
}

export const proposalStatus = (
  proposal: Proposal,
  now?: string | null
): "active" | "expired" => {
  if (!now) return "active"
  const expiresAt = Date.parse(proposal.expiresAt)
  if (Number.isNaN(expiresAt)) return "active"
  const nowMs = Date.parse(now)
  if (Number.isNaN(nowMs)) return "active"
  return expiresAt <= nowMs ? "expired" : "active"
}

export const confirmReviewInput = (
  thread: ThreadView,
  proposal: Proposal,
  now?: string | null
): { needId: string; body: ConfirmReview } | null => {
  if (!thread.needId) return null
  if (proposalStatus(proposal, now) === "expired") return null
  const body: ConfirmReview = {
    threadId: thread.threadId,
    proposalId: proposal.proposalId,
    expectedRevision: thread.revision,
    protoId: proposal.protoId ?? null,
    docId: proposal.docId ?? null,
  }
  return { needId: thread.needId, body }
}

export const withdrawProposalInput = (
  thread: ThreadView,
  proposal: Proposal | null | undefined,
  commandId: string
): WithdrawProposal | null => {
  if (!proposal) return null
  return {
    commandId,
    action: "withdraw_proposal",
    proposalId: proposal.proposalId,
    expectedRevision: thread.revision,
  }
}

export const proposalVersionLabels = (
  proposal: Proposal,
  refs: ArtifactRef[]
): string[] => {
  const ids = [proposal.protoId, proposal.docId].filter(
    (id): id is string => typeof id === "string" && id.length > 0
  )
  return ids.map((id) => {
    const ref = refs.find((candidate) => candidate.artifactId === id)
    return ref ? refLabel(ref) : "版本已不可用"
  })
}

export const renderableMessages = (
  messages: Message[] | undefined
): Message[] =>
  (messages ?? []).filter((message) => {
    if (message.role === "assistant" || message.role === "delta") {
      return message.content.trim().length > 0
    }
    return true
  })

export const isNearBottom = (
  scrollTop: number,
  scrollHeight: number,
  clientHeight: number,
  threshold = 80
): boolean => scrollHeight - scrollTop - clientHeight <= threshold

export const formatConversationError = (error: unknown): string => {
  if (typeof error === "object" && error !== null) {
    const message = (error as { message?: unknown }).message
    if (typeof message === "string" && message.trim()) return message
    if (error instanceof Error && error.message) return error.message
  }
  if (typeof error === "string" && error.trim()) return error
  return "发送失败，请稍后重试。"
}
