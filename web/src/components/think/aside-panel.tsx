import Link from "next/link"

type AsidePanelProps = {
  needId: string | null
}

const EmptyRow = ({ badge, text }: { badge: string; text: string }) => (
  <div className="flex items-start gap-2 rounded-md px-1 py-1.5">
    <span className="rounded bg-muted px-1.5 text-[10.5px] text-muted-foreground">
      {badge}
    </span>
    <span className="text-[12.2px] leading-snug text-muted-foreground">
      {text}
    </span>
  </div>
)

export const AsidePanel = ({ needId }: AsidePanelProps) => {
  return (
    <aside
      className="flex h-full min-h-0 flex-col gap-3 overflow-y-auto overscroll-contain"
      aria-label="会话参考"
    >
      <div className="rounded-[10px] border border-border bg-background shadow-sm">
        <div className="flex items-center justify-between border-b border-border px-3.5 py-2.5">
          <div className="text-[12.5px] font-semibold text-foreground">
            结论
            <span className="ml-1.5 font-normal text-muted-foreground">
              {needId ? "已挂需求" : "还没有"}
            </span>
          </div>
          {needId ? (
            <Link
              href={`/make/${needId}?tab=decision`}
              className="text-[12px] text-muted-foreground hover:text-foreground"
            >
              打开
            </Link>
          ) : null}
        </div>
        <div className="px-3.5 py-3 text-[12px] leading-relaxed text-muted-foreground">
          {needId ? (
            <p>
              本对话已挂到需求。点「打开」查看结论初稿（由挑点生成）；后续 delta 卡另开。
            </p>
          ) : (
            <p>
              聊到有结论时，先「＋收进」挑点，再点「生成需求」挂到需求工作区。
            </p>
          )}
        </div>
      </div>

      <div className="rounded-[10px] border border-border bg-background shadow-sm">
        <div className="border-b border-border px-3.5 py-2.5 text-[12.5px] font-semibold text-foreground">
          素材
        </div>
        <div className="space-y-3 px-3.5 py-3">
          <div>
            <div className="mb-1.5 text-[11px] font-semibold tracking-wide text-muted-foreground">
              引用来源
            </div>
            <EmptyRow badge="—" text="还没有引用资料" />
          </div>
          <div>
            <div className="mb-1.5 text-[11px] font-semibold tracking-wide text-muted-foreground">
              分支
            </div>
            <EmptyRow badge="归档" text="还没有分支方案" />
          </div>
        </div>
      </div>
    </aside>
  )
}
