"use client"

import { cn } from "@/lib/utils"

type ConclusionPathBannerProps = {
  pickedCount: number
}

const STEPS = [
  "回答澄清问题",
  "勾选「可勾选要点」或点「收进」",
  "点「生成需求结论」",
] as const

export const ConclusionPathBanner = ({
  pickedCount,
}: ConclusionPathBannerProps) => {
  const emphasizeStep2 = pickedCount === 0

  return (
    <div
      role="region"
      aria-label="生成需求结论步骤"
      data-testid="conclusion-path-banner"
      className="border-t border-border bg-muted/50 px-3.5 py-2"
    >
      <ol className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11.5px] text-muted-foreground">
        {STEPS.map((label, index) => {
          const stepNumber = index + 1
          const isStep2 = stepNumber === 2
          const emphasize = isStep2 && emphasizeStep2

          return (
            <li
              key={label}
              className={cn(
                "flex items-center gap-1.5",
                emphasize && "font-medium text-foreground"
              )}
            >
              {index > 0 ? (
                <span className="text-muted-foreground/60" aria-hidden>
                  →
                </span>
              ) : null}
              <span
                className={cn(
                  "inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px]",
                  emphasize
                    ? "bg-foreground text-background"
                    : "bg-muted-foreground/20 text-muted-foreground"
                )}
                aria-hidden
              >
                {stepNumber}
              </span>
              <span>{label}</span>
            </li>
          )
        })}
      </ol>
      {emphasizeStep2 ? (
        <p className="mt-1 text-[11px] text-muted-foreground">
          还没有收进要点
        </p>
      ) : null}
    </div>
  )
}
