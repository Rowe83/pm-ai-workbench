"use client"

import { cn } from "@/lib/utils"
import type { ConnectorStatus, LibraryNav as LibraryNavData } from "@/lib/library"

type LibraryNavProps = {
  group: string
  nav: LibraryNavData | null
  connector: ConnectorStatus | null
  onGroupChange: (group: string) => void
  onCreateKb: () => void
}

export const LibraryNav = ({
  group,
  nav,
  connector,
  onGroupChange,
  onCreateKb,
}: LibraryNavProps) => {
  const biz = nav?.biz ?? []
  const common = nav?.common ?? []
  const allCount = nav?.all_count ?? 0

  return (
    <aside className="rounded-xl border border-border bg-background">
      <div className="flex items-center justify-between border-b border-border px-3 py-2.5">
        <b className="text-[12.5px]">知识库</b>
        <button
          type="button"
          className="grid h-6 w-6 place-items-center rounded-md text-[14px] text-muted-foreground hover:bg-muted"
          title="新建知识库"
          aria-label="新建知识库"
          onClick={onCreateKb}
        >
          ＋
        </button>
      </div>

      <div className="p-1.5">
        <NavItem
          label="全部知识库"
          count={allCount}
          active={group === "all"}
          onClick={() => onGroupChange("all")}
        />
      </div>

      <div className="px-3 pb-1 pt-2 text-[10.5px] font-semibold tracking-wide text-muted-foreground">
        业务线 · {biz.length}
      </div>
      <div className="px-1.5 pb-1.5">
        {biz.map((item) => (
          <NavItem
            key={item.code}
            label={item.name}
            count={item.count}
            active={group === item.code}
            title={item.name}
            onClick={() => onGroupChange(item.code)}
          />
        ))}
      </div>

      <div className="px-3 pb-1 pt-2 text-[10.5px] font-semibold tracking-wide text-muted-foreground">
        公共库
      </div>
      <div className="px-1.5 pb-2">
        {common.map((item) => (
          <NavItem
            key={item.code}
            label={item.name}
            count={item.count}
            active={group === item.code}
            onClick={() => onGroupChange(item.code)}
          />
        ))}
      </div>

      <div className="flex items-center gap-2 border-t border-border px-3 py-2.5 text-[11.5px] text-muted-foreground">
        <span
          className={cn(
            "h-1.5 w-1.5 rounded-full",
            connector?.ok ? "bg-success" : "bg-warning"
          )}
          aria-hidden
        />
        {connector
          ? `${connector.ok ? "飞书 ✓" : "飞书 ⚠"} ${connector.last_sync} · ${connector.interval}`
          : "飞书状态加载中…"}
      </div>
    </aside>
  )
}

const NavItem = ({
  label,
  count,
  active,
  title,
  onClick,
}: {
  label: string
  count: number
  active: boolean
  title?: string
  onClick: () => void
}) => (
  <button
    type="button"
    title={title}
    className={cn(
      "mb-0.5 flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-[12.5px]",
      active
        ? "bg-secondary font-medium text-foreground"
        : "text-muted-foreground hover:bg-muted hover:text-foreground"
    )}
    onClick={onClick}
  >
    <span className="truncate">{label}</span>
    <span className="ml-2 shrink-0 text-[11px] text-muted-foreground">
      {count}
    </span>
  </button>
)
