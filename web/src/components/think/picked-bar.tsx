"use client"

import { Button } from "@/components/ui/button"

type PickedBarProps = {
  picked: string[]
  labels?: string[]
  onClear: () => void
  onCreateNeed: () => void
}

export const PickedBar = ({
  picked,
  labels,
  onClear,
  onCreateNeed,
}: PickedBarProps) => {
  const count = picked.length
  const previewIds = picked.slice(-2)
  const previewLabels = (labels ?? picked).slice(-2)

  return (
    <div className="flex flex-wrap items-center gap-2 border-t border-border bg-secondary px-3.5 py-2">
      <span className="text-[12px] text-muted-foreground">
        {count ? (
          <>
            已挑 <b className="text-foreground">{count}</b> 个点
          </>
        ) : (
          "还没挑点 · 点消息下的「＋」挑你认可的部分"
        )}
      </span>
      {previewIds.map((id, index) => {
        const label = previewLabels[index] ?? id
        return (
          <span
            key={id}
            className="rounded bg-background px-1.5 py-0.5 text-[11px] text-foreground"
          >
            {label.length > 12 ? `${label.slice(0, 12)}…` : label}
          </span>
        )
      })}
      {count > 2 ? (
        <span className="text-[11px] text-muted-foreground">+{count - 2}</span>
      ) : null}
      <span className="ml-auto flex gap-1.5">
        {count > 0 ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 text-[12px]"
            onClick={onClear}
          >
            清空
          </Button>
        ) : null}
        <Button
          type="button"
          size="sm"
          className="h-7 text-[12px]"
          onClick={onCreateNeed}
        >
          用{count ? `这 ${count} 个点` : "当前对话"}生成需求
        </Button>
      </span>
    </div>
  )
}
