"use client"

import { Button } from "@/components/ui/button"
import {
  confirmReviewInput,
  proposalStatus,
} from "@/components/studio/conversation/conversation-logic"
import type { ConversationReviewProps } from "@/components/studio/conversation/types"

export const ConversationReview = ({
  thread,
  proposal,
  now,
  busy,
  error,
  versionLabels,
  onConfirm,
  onWithdraw,
  canConfirm,
  canWithdraw,
}: ConversationReviewProps) => {
  const expired = proposalStatus(proposal, now) === "expired"
  const confirmDisabled = busy || expired || !canConfirm
  const withdrawDisabled = busy || !canWithdraw
  const gaps = proposal.gaps ?? []
  const versionText =
    versionLabels.length > 0
      ? `准备将${versionLabels.join(" 和 ")}作为评审版本保存到「我的需求」。`
      : "准备将当前讨论的成果作为评审版本保存到「我的需求」。"

  const handleConfirm = () => {
    const input = confirmReviewInput(thread, proposal, now)
    if (!input) return
    onConfirm(input)
  }

  return (
    <div
      data-testid="conversation-review"
      className="mx-auto mb-6 w-[min(740px,91%)] rounded-[12px] border border-primary/25 bg-accent/50 px-4 py-3"
    >
      <p className="text-sm font-medium">{versionText}</p>
      {gaps.length > 0 ? (
        <ul className="mt-1.5 space-y-1 text-[13px] text-muted-foreground">
          {gaps.map((gap) => (
            <li key={gap.code}>
              {gap.blocking ? "阻断" : "待确认"}
              {" · "}
              {gap.message}
            </li>
          ))}
        </ul>
      ) : null}
      {expired ? (
        <p className="mt-1.5 text-[13px] text-warning">
          提议已过期，请重新发起评审。
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="mt-1.5 text-[13px] text-destructive">
          {error}
        </p>
      ) : null}
      <div className="mt-3 flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          disabled={confirmDisabled}
          onClick={handleConfirm}
        >
          {busy ? "处理中…" : "确认纳入评审"}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={withdrawDisabled}
          onClick={() => onWithdraw(proposal)}
        >
          再改改
        </Button>
      </div>
    </div>
  )
}
