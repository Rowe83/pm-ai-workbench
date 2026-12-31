"use client"

import { useEffect, useState, type ReactNode } from "react"
import {
  ArrowLeft,
  ChevronRight,
  ExternalLink,
  MessageSquare,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import type { NeedDetail } from "@/lib/studio/generated"
import { cn } from "@/lib/utils"
import { refLabel } from "@/components/studio/artifacts/artifact-logic"
import {
  defaultSelectedRef,
  draftNoticeText,
  formatUpdatedAt,
  historyActionLabel,
  isHistoryLocated,
  linkTypeLabel,
  locateSource,
  progressSteps,
  resolveAnchorId,
  resolveHistoryRefs,
  resumeAvailability,
  runContinueDiscussion,
  selectReaderRefs,
  stageLabel,
  visibleLinks,
} from "@/components/studio/tracking/tracking-logic"
import type {
  StudioErrorLike,
  StudioNeedDetailProps,
} from "@/components/studio/tracking/types"

const STAGE_TONE: Record<NeedDetail["stage"], string> = {
  draft: "bg-muted text-muted-foreground",
  review: "bg-accent text-accent-foreground",
  developing: "bg-primary/10 text-primary",
  testing: "bg-warning/15 text-warning",
  released: "bg-success/15 text-success",
  unknown: "bg-muted text-muted-foreground",
}

const detailErrorMessage = (error: unknown): string => {
  if (typeof error === "object" && error !== null) {
    const message = (error as { message?: unknown }).message
    if (typeof message === "string" && message.trim()) return message
  }
  return "需求详情加载失败"
}

export const StudioNeedDetail = ({
  needId,
  detail,
  initialLocation,
  loading,
  error,
  timeZone,
  service,
  onBack,
  onRetry,
  onContinueDiscussion,
  onOpenConversation,
  onLocateSource,
  onStopArtifact,
  renderArtifacts,
  artifactDetail,
  previewUrl,
  artifactDetailLoading,
  artifactDetailError,
  onRetryArtifact,
  className,
}: StudioNeedDetailProps) => {
  const controlled = detail !== undefined
  const [remoteDetail, setRemoteDetail] = useState<NeedDetail | null>(null)
  const [remoteLoading, setRemoteLoading] = useState(false)
  const [remoteError, setRemoteError] = useState<StudioErrorLike | null>(null)
  const [reloadNonce, setReloadNonce] = useState(0)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [slotClosed, setSlotClosed] = useState(false)
  const [resuming, setResuming] = useState(false)
  const [resumeError, setResumeError] = useState<string | null>(null)

  useEffect(() => {
    if (controlled || !service) return
    let cancelled = false
    setRemoteLoading(true)
    setRemoteError(null)
    service
      .getNeed(needId)
      .then((result) => {
        if (!cancelled) setRemoteDetail(result)
      })
      .catch((err) => {
        if (!cancelled) setRemoteError({ message: detailErrorMessage(err) })
      })
      .finally(() => {
        if (!cancelled) setRemoteLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [controlled, service, needId, reloadNonce])

  const activeDetail = controlled ? detail : remoteDetail
  const activeLoading = controlled ? Boolean(loading) : remoteLoading
  const activeError = controlled ? error ?? null : remoteError
  const anchor = resolveAnchorId(initialLocation?.anchor)
  const canRetry = Boolean(onRetry || service)

  const handleRetry = () => {
    if (!controlled && service) {
      setReloadNonce((value) => value + 1)
      return
    }
    onRetry?.()
  }

  const backButton = onBack ? (
    <Button
      type="button"
      size="sm"
      variant="ghost"
      aria-label="返回我的需求"
      onClick={onBack}
    >
      <ArrowLeft className="size-4" aria-hidden="true" />
      返回
    </Button>
  ) : null

  const renderShell = (children: ReactNode) => (
    <section
      data-testid="studio-need-detail"
      data-anchor={anchor ?? undefined}
      aria-label="需求详情"
      className={cn("h-full min-h-0 overflow-auto bg-background", className)}
    >
      <div className="mx-auto w-full max-w-[920px] px-4 py-5 md:px-8 md:py-8">
        {backButton}
        {children}
      </div>
    </section>
  )

  if (!activeDetail) {
    const stateBody = activeLoading ? (
      <p className="py-16 text-center text-muted-foreground">加载中…</p>
    ) : activeError ? (
      <div
        role="alert"
        className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-[11px] border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm"
      >
        <span>{activeError.message}</span>
        {canRetry ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={handleRetry}
          >
            重试
          </Button>
        ) : null}
      </div>
    ) : (
      <p className="py-16 text-center text-muted-foreground">暂无需求详情</p>
    )
    return renderShell(stateBody)
  }

  const refs = selectReaderRefs(activeDetail)
  const notice = draftNoticeText(activeDetail)
  const resume = resumeAvailability(activeDetail)
  const steps = progressSteps(activeDetail.stage, activeDetail.stageSource)
  const progressUnknown =
    activeDetail.stage === "unknown" || !activeDetail.stageSource.trim()
  const links = visibleLinks(activeDetail.links)
  const pendingItems = activeDetail.pending ?? []
  const blockerItems = activeDetail.blockers ?? []
  const historyItems = activeDetail.history ?? []
  const ruleItems = activeDetail.rules ?? []
  const selectedRef = slotClosed
    ? null
    : selectedId
      ? refs.find((ref) => ref.artifactId === selectedId) ?? null
      : defaultSelectedRef(refs, initialLocation)

  const continueHandler =
    onContinueDiscussion ??
    (service?.resume ? () => service.resume?.(needId) : undefined)

  const handleContinue = async () => {
    if (!continueHandler || resuming) return
    setResuming(true)
    setResumeError(null)
    const result = await runContinueDiscussion({
      needId,
      onContinueDiscussion: continueHandler,
      onOpenConversation,
    })
    if (!result.ok) setResumeError(result.message)
    setResuming(false)
  }

  const handleSelectRef = (refId: string) => {
    if (!refs.some((ref) => ref.artifactId === refId)) return
    setSlotClosed(false)
    setSelectedId(refId)
  }

  const handleSlotClose = () => {
    setSelectedId(null)
    setSlotClosed(true)
  }

  const body = (
    <>
      <header className="mt-2 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-[22px] font-bold tracking-tight">
            {activeDetail.name}
          </h1>
          <span
            data-testid="need-detail-stage"
            className={cn(
              "inline-flex rounded-full px-2.5 py-0.5 text-[12px] font-medium",
              STAGE_TONE[activeDetail.stage] ??
                "bg-muted text-muted-foreground"
            )}
          >
            {stageLabel(activeDetail.stage, activeDetail.stageSource)}
          </span>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={!resume.allowed || resuming}
          onClick={() => {
            void handleContinue()
          }}
        >
          <MessageSquare className="size-4" aria-hidden="true" />
          继续讨论
        </Button>
      </header>
      {resume.reason ? (
        <p className="mt-2 text-[13px] text-muted-foreground">
          {resume.reason}
        </p>
      ) : null}
      {resumeError ? (
        <p role="alert" className="mt-2 text-[13px] text-destructive">
          {resumeError}
        </p>
      ) : null}

      <p className="mt-1.5 text-[13px] text-muted-foreground">
        {activeDetail.bizName ?? activeDetail.bizCode ?? "—"}
        {"　·　"}负责人 {activeDetail.ownerName}
        {"　·　"}
        {formatUpdatedAt(activeDetail.updatedAt, timeZone) || "时间未知"}
      </p>

      <div className="mt-5 flex flex-wrap items-center gap-2 text-[13px]">
        {steps.map((step, index) => (
          <span
            key={step.label}
            data-done={step.done ? "true" : "false"}
            className={cn(
              "whitespace-nowrap",
              step.done ? "font-semibold text-primary" : "text-muted-foreground"
            )}
          >
            {step.label}
            {index < steps.length - 1 ? (
              <span className="mx-3 inline-block h-px w-8 bg-border align-middle" />
            ) : null}
          </span>
        ))}
      </div>
      {progressUnknown ? (
        <p className="mt-2 text-[13px] text-muted-foreground">进度未同步</p>
      ) : null}

      {notice ? (
        <p
          data-testid="new-draft-notice"
          className="mt-4 rounded-[9px] bg-accent px-4 py-2.5 text-[13px] text-accent-foreground"
        >
          {notice}
        </p>
      ) : null}

      <section id="overview" className="mt-6">
        <h3 className="text-[16px] font-semibold">需求概述</h3>
        <p className="mt-2 whitespace-pre-line text-sm text-foreground/80">
          {activeDetail.overview}
        </p>
      </section>

      {ruleItems.length > 0 ? (
        <section id="rules" className="mt-6">
          <h3 className="text-[16px] font-semibold">核心业务规则</h3>
          <ul className="mt-2 space-y-1.5 text-sm text-foreground/80">
            {ruleItems.map((rule, index) => (
              <li key={`${index}-${rule}`} className="flex gap-2">
                <span aria-hidden="true" className="text-primary">·</span>
                <span className="whitespace-pre-line">{rule}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {activeDetail.nextAction ? (
        <section
          data-testid="need-next-action"
          className="mt-6 rounded-[11px] border border-border bg-card px-4 py-3"
        >
          <h3 className="text-[13px] font-medium text-muted-foreground">
            下一步
          </h3>
          <p className="mt-1 text-sm">{activeDetail.nextAction}</p>
        </section>
      ) : null}

      {pendingItems.length > 0 ? (
        <section
          data-testid="need-pending"
          className="mt-6 rounded-[11px] border border-warning/30 bg-warning/10 px-4 py-3"
        >
          <h3 className="text-[13px] font-medium text-foreground">待确认</h3>
          <ul className="mt-1.5 list-inside list-disc space-y-1 text-[13px] text-foreground/85">
            {pendingItems.map((item, index) => (
              <li key={`${index}-${item}`}>{item}</li>
            ))}
          </ul>
        </section>
      ) : null}

      {blockerItems.length > 0 ? (
        <section
          data-testid="need-blockers"
          className="mt-4 rounded-[11px] border border-destructive/30 bg-destructive/10 px-4 py-3"
        >
          <h3 className="text-[13px] font-medium text-foreground">阻断项</h3>
          <ul className="mt-1.5 list-inside list-disc space-y-1 text-[13px] text-foreground/85">
            {blockerItems.map((item, index) => (
              <li key={`${index}-${item}`}>{item}</li>
            ))}
          </ul>
        </section>
      ) : null}

      <section id="artifacts" className="mt-6">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-[16px] font-semibold">可用成果</h3>
          {activeDetail.review ? (
            <span
              data-testid="review-baseline"
              className="rounded-full bg-primary/10 px-2.5 py-0.5 text-[12px] font-medium text-primary"
            >
              评审版本 R{activeDetail.review.number}
            </span>
          ) : null}
        </div>
        <div className="mt-2 overflow-hidden rounded-[12px] border border-border bg-card">
          {refs.length === 0 ? (
            <p className="px-4 py-6 text-sm text-muted-foreground">
              暂无可展示的成果
            </p>
          ) : (
            refs.map((ref) => (
              <button
                key={ref.artifactId}
                type="button"
                onClick={() => handleSelectRef(ref.artifactId)}
                className="flex w-full items-center gap-2.5 border-b border-border/70 px-4 py-3 text-left text-sm transition last:border-b-0 hover:bg-accent/50"
              >
                <span className="flex-1">查看{refLabel(ref)}</span>
                <span className="text-[12px] text-muted-foreground">
                  {ref.createdBy}
                </span>
                <ChevronRight
                  className="size-4 text-muted-foreground"
                  aria-hidden="true"
                />
              </button>
            ))
          )}
        </div>
        {selectedRef && renderArtifacts
          ? renderArtifacts({
              mode: "reader",
              needId,
              selectedRef,
              visibleRefs: refs,
              onSelect: (ref) => handleSelectRef(ref.artifactId),
              onClose: handleSlotClose,
              onStop: onStopArtifact,
              artifactDetail: artifactDetail ?? null,
              previewUrl: previewUrl ?? null,
              detailLoading: artifactDetailLoading,
              detailError: artifactDetailError ?? null,
              onRetry: onRetryArtifact,
            })
          : null}
      </section>

      <section id="timeline" className="mt-6">
        <h3 className="text-[16px] font-semibold">时间线</h3>
        {historyItems.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">暂无记录</p>
        ) : (
          <ol className="mt-3 space-y-5 border-l border-border/80 pl-5">
            {historyItems.map((item) => {
              const source = locateSource(item)
              const located = isHistoryLocated(item, initialLocation)
              const refChips = resolveHistoryRefs(item, refs)
              const actionText = historyActionLabel(item.action)
              return (
                <li
                  key={item.id}
                  data-testid="history-item"
                  data-located={located ? "true" : "false"}
                  className="relative text-sm"
                >
                  <span
                    aria-hidden="true"
                    className="absolute -left-[25px] top-[7px] size-[9px] rounded-full bg-primary"
                  />
                  <p className="text-[12.5px] text-muted-foreground">
                    {formatUpdatedAt(item.recordedAt, timeZone)}
                    {" · "}
                    {item.actor}
                  </p>
                  <p className="mt-0.5 font-medium">{actionText}</p>
                  {item.reason && item.reason !== actionText ? (
                    <p className="mt-0.5 text-[13px] text-foreground/75">
                      {item.reason}
                    </p>
                  ) : null}
                  {refChips.length > 0 ? (
                    <p className="mt-1 text-[12.5px] text-muted-foreground">
                      {refChips.map((chip) => chip.label).join("、")}
                    </p>
                  ) : null}
                  {source && onLocateSource ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="link"
                      className="h-auto p-0 text-[12.5px]"
                      onClick={() => onLocateSource(source)}
                    >
                      原对话
                    </Button>
                  ) : null}
                </li>
              )
            })}
          </ol>
        )}
      </section>

      {links.length > 0 ? (
        <section id="links" className="mt-6">
          <h3 className="text-[16px] font-semibold">相关链接</h3>
          <ul className="mt-2 space-y-2">
            {links.map((link) => (
              <li key={`${link.type}-${link.url}`} className="text-sm">
                <a
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-primary hover:underline"
                >
                  <ExternalLink className="size-4" aria-hidden="true" />
                  {linkTypeLabel(link.type)} · {link.title}
                </a>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  )

  return renderShell(body)
}
