import Link from "next/link"
import type { Decision, Thread } from "@/lib/mock"

type AsidePanelProps = {
  thread: Thread
  decision?: Decision
}

export const AsidePanel = ({ thread, decision }: AsidePanelProps) => {
  return (
    <aside className="flex flex-col gap-3" aria-label="会话参考">
      <div className="rounded-[10px] border border-border bg-background shadow-sm">
        <div className="flex items-center justify-between border-b border-border px-3.5 py-2.5">
          <div className="text-[12.5px] font-semibold text-foreground">
            结论
            <span className="ml-1.5 font-normal text-muted-foreground">
              {decision ? `${decision.decided.length} 条已定` : "还没有"}
            </span>
          </div>
          {thread.needId ? (
            <Link
              href={`/make/${thread.needId}?tab=decision`}
              className="text-[12px] text-muted-foreground hover:text-foreground"
            >
              完整
            </Link>
          ) : null}
        </div>
        <div className="px-3.5 py-3 text-[12px] leading-relaxed text-muted-foreground">
          {decision ? (
            <>
              <div>
                已定 <b className="text-foreground">{decision.decided.length}</b>
                {" · "}
                否掉 <b className="text-foreground">{decision.rejected.length}</b>
                {" · "}
                还没定{" "}
                <b className="text-foreground">{decision.pending.length}</b>
              </div>
              <p className="mt-1 text-[11.5px]">
                全量在需求的「结论」页签里，这里只报数
              </p>
            </>
          ) : (
            <p>
              聊到有结论时，这里会自动攒出「已定 / 否掉 / 还没定」三栏，不用你手动整理。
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
            {(thread.drawer.sources.length
              ? thread.drawer.sources
              : [{ title: "还没有引用资料", level: "—" }]
            ).map((source) => (
              <div
                key={`${source.level}-${source.title}`}
                className="flex items-start gap-2 rounded-md px-1 py-1.5"
              >
                <span className="rounded bg-muted px-1.5 text-[10.5px] text-muted-foreground">
                  {source.level}
                </span>
                <span className="text-[12.2px] leading-snug text-muted-foreground">
                  {source.title}
                </span>
              </div>
            ))}
          </div>
          <div>
            <div className="mb-1.5 text-[11px] font-semibold tracking-wide text-muted-foreground">
              分支
            </div>
            {(thread.drawer.branches.length
              ? thread.drawer.branches
              : [{ title: "还没有分支方案", active: false }]
            ).map((branch) => (
              <div
                key={branch.title}
                className="flex items-start gap-2 rounded-md px-1 py-1.5"
              >
                <span
                  className={
                    branch.active
                      ? "rounded bg-secondary px-1.5 text-[10.5px] text-foreground"
                      : "rounded bg-muted px-1.5 text-[10.5px] text-muted-foreground"
                  }
                >
                  {branch.active ? "当前" : "归档"}
                </span>
                <span className="text-[12.2px] leading-snug text-muted-foreground">
                  {branch.title}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </aside>
  )
}
