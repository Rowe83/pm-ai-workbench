"use client"

import { Button } from "@/components/ui/button"
import type { DeltaItem, DeltaStatus } from "@/lib/think"
import { cn } from "@/lib/utils"

type DeltaCardProps = {
  decided: DeltaItem[]
  pending: DeltaItem[]
  status: DeltaStatus
  /** Disable buttons on every proposed card while any resolve is in flight */
  busy?: boolean
  /** Show “处理中…” only on the card whose resolve is active */
  resolving?: boolean
  onAccept: () => void
  onReject: () => void
}

const statusLabel = (status: DeltaStatus): string => {
  if (status === "accepted") return "已收进结论"
  if (status === "rejected") return "先不收 · 结论不动"
  return "点 ✓ 才进结论"
}

export const DeltaCard = ({
  decided,
  pending,
  status,
  busy = false,
  resolving = false,
  onAccept,
  onReject,
}: DeltaCardProps) => {
  const proposed = status === "proposed"

  return (
    <div className="flex gap-2.5">
      <div
        className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-success/10 text-[11px] font-semibold text-success"
        aria-hidden
      >
        ✓
      </div>
      <div className="min-w-0 flex-1">
        <div className="mb-1 text-[11.5px] text-muted-foreground">
          结论 · {statusLabel(status)}
        </div>
        <div
          className={cn(
            "rounded-xl border border-border px-3.5 py-3",
            status === "accepted" && "bg-success/5",
            status === "rejected" && "opacity-60"
          )}
        >
          <div className="mb-2 text-[12.5px] font-medium">
            {decided.length} 条建议已定 · {pending.length} 条还没定
          </div>
          <div className="space-y-2">
            {decided.map((item, index) => (
              <div
                key={`decided-${index}-${item.text}`}
                className="flex gap-2 text-[12px]"
              >
                <span className="h-fit rounded bg-success/10 px-1.5 text-[10.5px] text-success">
                  已定
                </span>
                <div>
                  <div className="font-medium">{item.text}</div>
                  {item.basis ? (
                    <div className="text-[11.5px] text-muted-foreground">
                      依据：{item.basis}
                    </div>
                  ) : null}
                </div>
              </div>
            ))}
            {pending.map((item, index) => (
              <div
                key={`pending-${index}-${item.text}`}
                className="flex gap-2 text-[12px]"
              >
                <span className="h-fit rounded bg-warning/10 px-1.5 text-[10.5px] text-warning">
                  待定
                </span>
                <div className="font-medium">{item.text}</div>
              </div>
            ))}
          </div>
          {proposed ? (
            <div className="mt-3 flex gap-2">
              <Button
                type="button"
                size="sm"
                className="h-7 text-[12px]"
                disabled={busy}
                onClick={onAccept}
                aria-label="全部收下结论增量"
              >
                {resolving ? "处理中…" : "✓ 全部收下"}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 text-[12px]"
                disabled={busy}
                onClick={onReject}
                aria-label="先不收结论增量"
              >
                先不收
              </Button>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  )
}
