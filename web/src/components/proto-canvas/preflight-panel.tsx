"use client"

import { Button } from "@/components/ui/button"
import type {
  PreflightIssue,
  PreflightResult,
  PreflightUiState,
} from "@/lib/proto"
import { cn } from "@/lib/utils"

type PreflightPanelProps = {
  state: PreflightUiState
  result: PreflightResult | null
  loading: boolean
  onRefresh: () => void
}

type IssueListProps = {
  label: string
  issues: PreflightIssue[]
  tone: "error" | "warning"
}

const IssueList = ({ label, issues, tone }: IssueListProps) => {
  if (issues.length === 0) return null
  return (
    <div>
      <h3
        className={cn(
          "text-[11px] font-semibold",
          tone === "error" ? "text-destructive" : "text-warning"
        )}
      >
        {label}（{issues.length}）
      </h3>
      <ul role="list" aria-label={label} className="mt-0.5 space-y-0.5">
        {issues.map((issue, index) => (
          <li
            key={`${issue.code}-${index}`}
            className={cn(
              "flex items-start gap-1.5 text-[12px] leading-snug",
              tone === "error" ? "text-destructive" : "text-warning"
            )}
          >
            <span aria-hidden>{tone === "error" ? "●" : "▲"}</span>
            <span>
              <span className="mr-1 rounded bg-muted px-1 font-mono text-[10.5px] text-muted-foreground">
                {issue.code}
              </span>
              {issue.message}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

export const PreflightPanel = ({
  state,
  result,
  loading,
  onRefresh,
}: PreflightPanelProps) => {
  const ready = state === "ready" ? result : null
  const clean =
    ready !== null &&
    ready.ok &&
    ready.errors.length === 0 &&
    ready.warnings.length === 0
  const blocked = ready !== null && (!ready.ok || ready.errors.length > 0)

  return (
    <section
      aria-label="定稿前检查"
      aria-live="polite"
      className={cn(
        "flex items-start gap-3 border-b border-border px-4 py-2",
        blocked ? "bg-destructive/5" : "bg-background"
      )}
    >
      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="text-[12px] font-medium">
          定稿前检查
          {blocked ? (
            <span className="ml-2 text-destructive">存在阻断问题，需修复后才能定稿</span>
          ) : null}
        </div>
        {state === "loading" ? (
          <p className="text-[12px] text-muted-foreground">检查中…</p>
        ) : null}
        {state === "error" ? (
          <p role="alert" className="text-[12px] text-destructive">
            检查失败，暂不能定稿
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="ml-2 h-6"
              disabled={loading}
              onClick={onRefresh}
            >
              重试
            </Button>
          </p>
        ) : null}
        {clean ? (
          <p className="text-[12px] text-success">检查通过</p>
        ) : null}
        {ready ? (
          <>
            <IssueList label="阻断问题" issues={ready.errors} tone="error" />
            <IssueList label="提示" issues={ready.warnings} tone="warning" />
          </>
        ) : null}
      </div>
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="h-7 shrink-0"
        disabled={loading}
        aria-label="重新检查定稿前问题"
        onClick={onRefresh}
      >
        {loading ? "检查中…" : "重新检查"}
      </Button>
    </section>
  )
}
