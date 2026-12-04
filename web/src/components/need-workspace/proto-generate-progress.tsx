"use client"

import { Button } from "@/components/ui/button"
import {
  PROTO_GENERATE_STAGE_LABEL,
  type ProtoGenerateProgress as ProgressState,
} from "@/components/need-workspace/use-proto-generate"
import { cn } from "@/lib/utils"

type ProtoGenerateProgressProps = {
  progress: ProgressState
  onCancel: () => void
}

const STAGES = ["planning", "structure", "preview", "done"] as const

export const ProtoGenerateProgress = ({
  progress,
  onCancel,
}: ProtoGenerateProgressProps) => {
  const currentIndex = STAGES.indexOf(progress.stage)

  return (
    <section
      className="mx-3 mb-2 rounded-lg border border-border bg-muted/40 px-3 py-2"
      aria-live="polite"
      aria-label="原型生成进度"
    >
      <div className="flex flex-wrap items-center gap-2 text-[12px]">
        {STAGES.map((stage, index) => (
          <span
            key={stage}
            className={cn(
              "rounded-md px-2 py-0.5",
              index <= currentIndex
                ? "bg-secondary font-medium text-foreground"
                : "text-muted-foreground"
            )}
          >
            {PROTO_GENERATE_STAGE_LABEL[stage]}
          </span>
        ))}
        {progress.active ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="ml-auto h-7"
            onClick={onCancel}
          >
            取消
          </Button>
        ) : null}
      </div>
      {progress.error ? (
        <p role="alert" className="mt-1 text-[12px] text-destructive">
          {progress.error}
        </p>
      ) : null}
    </section>
  )
}