"use client"

import Link from "next/link"
import { useEffect, useState } from "react"
import { X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

export const decisionBannerDismissKey = (needId: string): string =>
  `pm-ai-decision-banner-dismiss-${needId}`

export const isDecisionBannerDismissed = (
  needId: string,
  storage: Pick<Storage, "getItem">
): boolean => storage.getItem(decisionBannerDismissKey(needId)) === "1"

type DecisionGuidanceBannerProps = {
  needId: string
  thinkHref?: string | null
  className?: string
}

export const DecisionGuidanceBanner = ({
  needId,
  thinkHref,
  className,
}: DecisionGuidanceBannerProps) => {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    if (typeof window === "undefined") return
    setVisible(!isDecisionBannerDismissed(needId, sessionStorage))
  }, [needId])

  const handleDismiss = () => {
    sessionStorage.setItem(decisionBannerDismissKey(needId), "1")
    setVisible(false)
  }

  if (!visible) return null

  const thinkLink = thinkHref ?? "/think"
  const decisionHref = `/make/${needId}?tab=decision`

  return (
    <div
      role="status"
      data-testid="decision-guidance-banner"
      className={cn(
        "mb-4 flex flex-col gap-3 rounded-[10px] border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-[12.5px] text-foreground shadow-sm sm:flex-row sm:items-center",
        className
      )}
    >
      <div className="min-w-0 flex-1">
        <p className="font-medium">尚未形成结构化决策</p>
        <p className="mt-1 text-[12px] leading-relaxed text-muted-foreground">
          建议在聊需求中勾选要点并挂载，或打开决策 Tab 查看与整理。
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
        <Button asChild size="sm" variant="default" className="h-8 text-[12px]">
          <Link href={thinkLink}>去聊需求</Link>
        </Button>
        <Button asChild size="sm" variant="outline" className="h-8 text-[12px]">
          <Link href={decisionHref}>查看决策</Link>
        </Button>
        <button
          type="button"
          onClick={handleDismiss}
          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-background hover:text-foreground"
          aria-label="关闭引导"
        >
          <X className="h-4 w-4" aria-hidden />
        </button>
      </div>
    </div>
  )
}