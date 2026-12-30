"use client"

import { LoaderCircle, RotateCcw, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  jobRowView,
  jobStatusText,
} from "@/components/studio/conversation/conversation-logic"
import type { ConversationJobRowProps } from "@/components/studio/conversation/types"

export const ConversationJobRow = ({
  job,
  queueText,
  onWithdrawQueue,
  onStop,
  onRetry,
  onDismiss,
}: ConversationJobRowProps) => {
  const view = jobRowView(job)

  return (
    <div
      data-testid="conversation-job"
      data-job-id={job.jobId}
      data-status={job.status}
      className="mx-auto mb-6 w-[min(740px,91%)]"
    >
      {view.kind === "queued" ? (
        <div className="flex flex-wrap items-center gap-2 text-[13px] text-muted-foreground">
          <span>
            排队中{queueText ? ` · ${queueText}` : ""}，将在当前任务完成后执行
          </span>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            aria-label="撤回"
            onClick={() => onWithdrawQueue(job)}
          >
            撤回
          </Button>
        </div>
      ) : view.kind === "executing" ? (
        <div className="flex flex-wrap items-center gap-2 text-[13px] text-foreground">
          <LoaderCircle
            className="size-4 animate-spin text-primary"
            aria-hidden="true"
          />
          <span className="flex-1">{jobStatusText(job)}</span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            aria-label="停止"
            onClick={() => onStop(job)}
          >
            停止
          </Button>
        </div>
      ) : view.kind === "awaiting-input" ? (
        <div className="text-[13px] text-muted-foreground">
          任务已暂停：请补充说明后发送，将继续本任务。
        </div>
      ) : view.kind === "retryable" ? (
        <div className="flex flex-wrap items-center gap-2 text-[13px] text-foreground">
          <span className="flex-1">
            {jobStatusText(job)}
            {job.errorCode ? ` · ${job.errorCode}` : ""}
          </span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            aria-label="重试"
            onClick={() => onRetry(job)}
          >
            <RotateCcw className="size-3.5" aria-hidden="true" />
            重试
          </Button>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            aria-label="关闭任务提示"
            title="关闭任务提示"
            onClick={() => onDismiss(job)}
          >
            <X className="size-4" aria-hidden="true" />
          </Button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2 text-[13px] text-muted-foreground">
          <span className="flex-1">
            {jobStatusText(job)}
            {job.errorCode ? ` · ${job.errorCode}` : ""}
          </span>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            aria-label="关闭任务提示"
            title="关闭任务提示"
            onClick={() => onDismiss(job)}
          >
            知道了
          </Button>
        </div>
      )}
    </div>
  )
}
