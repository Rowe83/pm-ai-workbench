import Link from "next/link"
import { Trash2 } from "lucide-react"
import type { MakeListRow } from "@/lib/needs"
import { formatRowUpdatedAt } from "@/lib/needs"
import { cn } from "@/lib/utils"
import type { MouseEvent } from "react"

type MakeListItemProps = {
  row: MakeListRow
  owner: string
  protoPageCount: number | null
  onDelete?: (row: MakeListRow) => void
}

export const MakeListItem = ({
  row,
  owner,
  protoPageCount,
  onDelete,
}: MakeListItemProps) => {
  const stageDone = row.stage === 4 || row.archived
  const nextActionClass = row.delivered
    ? "bg-success/10 text-success"
    : row.stage === 0
      ? "bg-muted text-muted-foreground"
      : "bg-warning/10 text-warning"

  const showDelete = row.deletable && !row.demo && Boolean(onDelete)

  const handleDeleteClick = (event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault()
    event.stopPropagation()
    onDelete?.(row)
  }

  return (
    <div className="group flex items-center rounded-[10px] border border-border bg-background shadow-sm transition-colors hover:border-[#e2e2e3]">
      <Link
        href={`/make/${row.id}`}
        className="flex min-w-0 flex-1 items-center gap-3.5 px-4 py-3.5"
        aria-label={`${row.name}，${row.stageLabel}`}
      >
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2 text-[13px] font-medium text-foreground">
            <span className="truncate">{row.name}</span>
            <span
              className={cn(
                "inline-flex h-[18px] items-center rounded-[5px] px-1.5 text-[10.5px]",
                stageDone
                  ? "bg-success/10 text-success"
                  : "bg-muted text-muted-foreground"
              )}
            >
              {row.stageLabel}
            </span>
            {row.demo ? (
              <span className="inline-flex h-[18px] items-center rounded-[5px] bg-muted px-1.5 text-[10.5px] text-muted-foreground">
                演示
              </span>
            ) : null}
            {row.archived ? (
              <span className="inline-flex h-[18px] items-center rounded-[5px] bg-success/10 px-1.5 text-[10.5px] text-success">
                归档
              </span>
            ) : null}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11.5px] text-muted-foreground">
            <span>{owner}</span>
            <span>·</span>
            <span>更新于 {formatRowUpdatedAt(row)}</span>
            <span>·</span>
            <span>
              {row.sourceTitle
                ? `来自对话「${row.sourceTitle}」`
                : "还没有对话"}
            </span>
            {protoPageCount ? (
              <>
                <span>·</span>
                <span>{protoPageCount} 屏原型</span>
              </>
            ) : null}
          </div>
        </div>
        <span
          className={cn(
            "inline-flex h-6 shrink-0 items-center rounded-md px-2 text-[11.5px]",
            nextActionClass
          )}
        >
          {row.delivered ? row.nextLabel : `下一步：${row.nextLabel}`}
        </span>
        <span
          className="text-muted-foreground transition-colors group-hover:text-foreground"
          aria-hidden
        >
          →
        </span>
      </Link>
      {showDelete ? (
        <button
          type="button"
          onClick={handleDeleteClick}
          aria-label={`删除需求 ${row.name}`}
          title="删除需求"
          className="mr-3 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Trash2 className="h-3.5 w-3.5" aria-hidden />
        </button>
      ) : null}
    </div>
  )
}
