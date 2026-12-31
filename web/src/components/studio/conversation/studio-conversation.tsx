"use client"

import { useEffect, useRef, useState, type ReactNode } from "react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { findRefById, isJobActive } from "@/components/studio/artifacts/artifact-logic"
import {
  evaluateSubmit,
  formatConversationError,
  isNearBottom,
  latestHeadRef,
  primaryJob,
  proposalVersionLabels,
  queuedJobText,
  renderableMessages,
  retryStepId,
  visibleArtifactRefs,
  withdrawProposalInput,
} from "@/components/studio/conversation/conversation-logic"
import { ConversationComposer } from "@/components/studio/conversation/conversation-composer"
import { ConversationJobRow } from "@/components/studio/conversation/conversation-jobs"
import { ConversationMessageView } from "@/components/studio/conversation/conversation-message"
import { ConversationReview } from "@/components/studio/conversation/conversation-review"
import { ConversationThreads } from "@/components/studio/conversation/conversation-threads"
import type {
  ConversationArtifactsSlot,
  StudioConversationProps,
} from "@/components/studio/conversation/types"
import type { ConfirmReview, JobView, Proposal } from "@/lib/studio/generated"

const newCommandId = (): string => crypto.randomUUID()

export const StudioConversation = ({
  threadId,
  thread: threadProp,
  jobs: jobsProp,
  loading,
  error,
  onReload,
  now,
  service,
  draft: draftProp,
  onDraftChange,
  suggestions,
  bizLines,
  bizCode,
  onBizChange,
  recentThreads,
  recentLoading,
  onOpenThread,
  onNewThread,
  onThreadCreated,
  initialView,
  artifacts: artifactsProps,
  className,
}: StudioConversationProps) => {
  const thread = threadProp ?? null
  const jobs =
    jobsProp !== undefined ? (jobsProp ?? []) : (thread?.activeJobs ?? [])
  const messages = renderableMessages(thread?.messages)
  const refs = visibleArtifactRefs(thread)
  const activeJobs = jobs.filter(isJobActive)
  const creationJobs = activeJobs.filter((job) =>
    job.steps?.some((step) => ["design", "spec", "prototype", "document"].includes(step.kind)),
  )

  const controlledSelection =
    artifactsProps !== null &&
    artifactsProps !== undefined &&
    artifactsProps.selectedRef !== undefined

  const [internalDraft, setInternalDraft] = useState("")
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [paneClosed, setPaneClosed] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [reviewBusy, setReviewBusy] = useState(false)
  const [reviewError, setReviewError] = useState<string | null>(null)
  const [dismissedJobIds, setDismissedJobIds] = useState<string[]>([])

  const createdRef = useRef(false)
  const seenJobIdsRef = useRef<Set<string>>(new Set())
  const prevHeadIdRef = useRef<string | null>(null)
  const prevExternalRefIdRef = useRef<string | null>(null)
  const stickRef = useRef(true)
  const positionedMessageRef = useRef<string | null>(null)
  const feedRef = useRef<HTMLDivElement>(null)

  const draft = draftProp !== undefined ? draftProp : internalDraft
  const changeDraft = (value: string) => {
    if (draftProp === undefined) setInternalDraft(value)
    onDraftChange?.(value)
  }

  const explicitRef = controlledSelection
    ? artifactsProps?.selectedRef ?? null
    : selectedId
      ? findRefById(refs, selectedId)
      : null
  const initialRef = initialView?.artifactId
    ? findRefById(refs, initialView.artifactId)
    : null
  const selectedRef = explicitRef ?? initialRef
  const paneOpen = !paneClosed && (Boolean(selectedRef) || creationJobs.length > 0)
  const paneJob = primaryJob(creationJobs)
  const visibleJobs = jobs.filter(
    (job) => job.status !== "succeeded" && !dismissedJobIds.includes(job.jobId)
  )
  const headId = latestHeadRef(thread?.heads)?.artifactId ?? null
  const activeJobKey = creationJobs.map((job) => job.jobId).join(",")
  const feedSignature = `${messages.length}|${visibleJobs
    .map((job) => `${job.jobId}:${job.status}`)
    .join(",")}|${thread?.proposal?.proposalId ?? ""}`

  // 新任务出现时重新展开作品区（关闭视图不取消任务）。
  useEffect(() => {
    for (const jobId of activeJobKey.split(",")) {
      if (!jobId) continue
      if (!seenJobIdsRef.current.has(jobId)) {
        seenJobIdsRef.current.add(jobId)
        setPaneClosed(false)
      }
    }
  }, [activeJobKey])

  // 新成果出现或进入带成果的会话时，自动选中最新版本。
  useEffect(() => {
    if (controlledSelection) return
    if (headId && headId !== prevHeadIdRef.current) {
      setPaneClosed(false)
      setSelectedId(headId)
    }
    prevHeadIdRef.current = headId
  }, [headId, controlledSelection])

  // 宿主外部改变选中版本时视为新的打开动作。
  useEffect(() => {
    if (!controlledSelection) return
    const id = artifactsProps?.selectedRef?.artifactId ?? null
    if (id && id !== prevExternalRefIdRef.current) setPaneClosed(false)
    prevExternalRefIdRef.current = id
  }, [controlledSelection, artifactsProps?.selectedRef?.artifactId])

  // 用户停留在底部时跟随新内容滚动，正在阅读时不强拉到底。
  useEffect(() => {
    const node = feedRef.current
    if (!node || !stickRef.current) return
    node.scrollTop = node.scrollHeight
  }, [feedSignature])

  useEffect(() => {
    const messageId = initialView?.messageId
    if (!messageId || messageId === positionedMessageRef.current || typeof document === "undefined") return
    const node = feedRef.current?.querySelector(
      `[data-message-id="${messageId}"]`
    )
    if (!node) return
    positionedMessageRef.current = messageId
    node.scrollIntoView({ block: "center" })
  }, [initialView?.messageId, messages.length])

  useEffect(() => {
    if (!notice || typeof window === "undefined") return
    const timer = window.setTimeout(() => setNotice(null), 2400)
    return () => window.clearTimeout(timer)
  }, [notice])

  const handleFeedScroll = (event: React.UIEvent<HTMLDivElement>) => {
    const node = event.currentTarget
    stickRef.current = isNearBottom(
      node.scrollTop,
      node.scrollHeight,
      node.clientHeight
    )
  }

  const openArtifact = (refId: string) => {
    const target = findRefById(refs, refId)
    if (!target) return
    setPaneClosed(false)
    if (controlledSelection) {
      artifactsProps?.onSelectChange?.(target)
      return
    }
    setSelectedId(target.artifactId)
  }

  const handleSlotSelect = (ref: { artifactId: string }) => {
    openArtifact(ref.artifactId)
  }

  const handleSlotClose = () => {
    setPaneClosed(true)
    if (controlledSelection) artifactsProps?.onSelectChange?.(null)
    if (!controlledSelection) setSelectedId(null)
  }

  const runService = async (action: () => Promise<unknown> | unknown) => {
    try {
      await action()
      return true
    } catch (err) {
      setSubmitError(formatConversationError(err))
      return false
    }
  }

  const handleSubmit = async () => {
    if (!service || submitting) return
    if (!threadId) {
      setNotice("会话尚未就绪，请稍候重试。")
      return
    }
    const evaluation = evaluateSubmit({
      text: draft,
      commandId: newCommandId(),
      expectedRevision: thread?.revision ?? 0,
      create: !thread && !createdRef.current,
      bizCode,
      view: selectedRef
        ? { kind: selectedRef.kind, artifactId: selectedRef.artifactId }
        : null,
      jobs,
    })
    if (evaluation.action === "ignore") return
    if (evaluation.action === "reject") {
      setNotice(evaluation.notice)
      return
    }
    setSubmitting(true)
    setSubmitError(null)
    const ok = await runService(() => service.submit(evaluation.command))
    setSubmitting(false)
    if (!ok) return
    changeDraft("")
    if (evaluation.command.create) {
      createdRef.current = true
      onThreadCreated?.(threadId)
    }
    if (evaluation.notice) setNotice(evaluation.notice)
  }

  const handleStopJob = async (job: JobView) => {
    if (!service) return
    await runService(() => service.stop(job))
  }

  const handleWithdrawQueue = async (job: JobView) => {
    if (!service) return
    const text = queuedJobText(thread, job)
    const ok = await runService(() => service.stop(job))
    if (ok && text) changeDraft(text)
  }

  const handleRetryJob = async (job: JobView) => {
    if (!service) return
    const stepId = retryStepId(job)
    if (!stepId) {
      setNotice("该任务没有可重试的步骤。")
      return
    }
    await runService(() => service.retry(job, stepId))
  }

  const handleDismissJob = (job: JobView) => {
    setDismissedJobIds((previous) => [...previous, job.jobId])
  }

  const handleSlotStop = () => {
    if (!paneJob) return
    void handleStopJob(paneJob)
  }

  const handleConfirmReview = async (input: {
    needId: string
    body: ConfirmReview
  }) => {
    if (!service?.confirmReview || reviewBusy) return
    setReviewBusy(true)
    setReviewError(null)
    try {
      await service.confirmReview(input)
    } catch (err) {
      setReviewError(formatConversationError(err))
    } finally {
      setReviewBusy(false)
    }
  }

  const handleWithdrawProposal = async (proposal: Proposal) => {
    if (!service?.withdrawProposal || !thread || reviewBusy) return
    const command = withdrawProposalInput(thread, proposal, newCommandId())
    if (!command) return
    setReviewBusy(true)
    setReviewError(null)
    try {
      await service.withdrawProposal(command)
    } catch (err) {
      setReviewError(formatConversationError(err))
    } finally {
      setReviewBusy(false)
    }
  }

  const slot: ConversationArtifactsSlot = {
    mode: "author",
    needId: thread?.needId ?? "",
    selectedRef,
    visibleRefs: refs,
    job: paneJob,
    onSelect: handleSlotSelect,
    onClose: handleSlotClose,
    onStop: handleSlotStop,
    onSave: artifactsProps?.onSaveDocument,
    onDirtyChange: undefined,
    artifactDetail: artifactsProps?.artifactDetail ?? null,
    previewUrl: artifactsProps?.previewUrl ?? null,
    detailLoading: Boolean(artifactsProps?.artifactLoading),
    detailError: artifactsProps?.artifactError ?? null,
    onRetry: artifactsProps?.onRetryArtifact,
    revision: artifactsProps?.revision ?? thread?.revision ?? 0,
  }

  const threadsRail =
    recentThreads !== undefined && recentThreads !== null ? (
      <ConversationThreads
        threads={recentThreads}
        activeThreadId={threadId ?? null}
        loading={recentLoading}
        onOpenThread={onOpenThread}
        onNewThread={onNewThread}
      />
    ) : null

  const composer = (
    <ConversationComposer
      value={draft}
      placeholder={thread ? "继续描述你的想法…" : "说说你的想法…"}
      suggestions={suggestions ?? []}
      suggestionPlacement={thread ? "above" : "below"}
      bizLines={bizLines ?? []}
      bizCode={bizCode ?? null}
      submitting={submitting}
      onChange={changeDraft}
      onSubmit={() => {
        void handleSubmit()
      }}
      onBizChange={onBizChange}
    />
  )

  const alertRow = (message: string, onRetry?: () => void) => (
    <div
      role="alert"
      className="mx-auto mb-2 flex w-[min(740px,91%)] items-center justify-between gap-3 rounded-[11px] border border-destructive/30 bg-destructive/10 px-4 py-2.5 text-sm"
    >
      <span>{message}</span>
      {onRetry ? (
        <Button type="button" size="sm" variant="outline" onClick={onRetry}>
          重试
        </Button>
      ) : null}
    </div>
  )

  let content: ReactNode
  if (!thread) {
    if (error) {
      content = (
        <div className="flex min-h-0 flex-1 items-center justify-center p-4">
          {alertRow(error.message, onReload)}
        </div>
      )
    } else if (loading) {
      content = (
        <div className="flex min-h-0 flex-1 items-center justify-center p-4 text-sm text-muted-foreground">
          加载中…
        </div>
      )
    } else {
      content = (
        <div
          data-testid="conversation-landing"
          className="flex min-h-0 flex-1 flex-col items-center justify-center px-4 pb-4"
        >
          <div className="mb-7 flex flex-col items-center gap-3 text-center md:mb-8">
            <span
              aria-hidden="true"
              className="grid size-[60px] place-items-center rounded-[16px] bg-gradient-to-br from-[#4259f6] to-[#1526a7] text-[15px] font-bold text-white shadow-[0_6px_14px_rgba(102,140,252,0.26)]"
            >
              知
            </span>
            <h1 className="text-2xl font-semibold tracking-tight md:text-[31px]">
              今天想解决什么问题？
            </h1>
          </div>
          {composer}
        </div>
      )
    }
  } else {
    content = (
      <>
        <div
          ref={feedRef}
          data-testid="conversation-feed"
          onScroll={handleFeedScroll}
          className="min-h-0 flex-1 overflow-y-auto px-1 pt-6 md:pt-7"
        >
          {messages.map((message) => (
            <ConversationMessageView
              key={message.id}
              message={message}
              located={message.id === (initialView?.messageId ?? null)}
              onOpenArtifact={(ref) => openArtifact(ref.artifactId)}
            />
          ))}
          {visibleJobs.map((job) => (
            <ConversationJobRow
              key={job.jobId}
              job={job}
              queueText={queuedJobText(thread, job)}
              onWithdrawQueue={(target) => {
                void handleWithdrawQueue(target)
              }}
              onStop={(target) => {
                void handleStopJob(target)
              }}
              onRetry={(target) => {
                void handleRetryJob(target)
              }}
              onDismiss={handleDismissJob}
            />
          ))}
          {thread.proposal ? (
            <ConversationReview
              thread={thread}
              proposal={thread.proposal}
              now={now ?? null}
              busy={reviewBusy}
              error={reviewError}
              versionLabels={proposalVersionLabels(thread.proposal, refs)}
              onConfirm={(input) => {
                void handleConfirmReview(input)
              }}
              onWithdraw={(proposal) => {
                void handleWithdrawProposal(proposal)
              }}
              canConfirm={Boolean(service?.confirmReview)}
              canWithdraw={Boolean(service?.withdrawProposal)}
            />
          ) : null}
        </div>
        {error ? (
          <div className="pt-1">
            {alertRow(error.message, onReload)}
          </div>
        ) : null}
        {submitError ? (
          <div className="pt-1">{alertRow(submitError)}</div>
        ) : null}
        {notice ? (
          <div
            role="status"
            data-testid="conversation-notice"
            className="mx-auto mb-2 w-[min(740px,91%)] rounded-[9px] bg-accent px-3 py-1.5 text-[13px] text-accent-foreground"
          >
            {notice}
          </div>
        ) : null}
        {composer}
      </>
    )
  }

  return (
    <section
      data-testid="studio-conversation"
      aria-label="对话工作区"
      className={cn("flex h-full min-h-0 overflow-hidden bg-background", className)}
    >
      {threadsRail}
      <div
        className={cn(
          "relative flex min-h-0 min-w-0 flex-1 flex-col",
          paneOpen && "md:min-w-[315px]"
        )}
      >
        {content}
      </div>
      {paneOpen && artifactsProps?.render
        ? artifactsProps.render(slot)
        : null}
    </section>
  )
}
