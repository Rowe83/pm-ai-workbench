"use client"

import Link from "next/link"
import { InboxView } from "@/components/inbox/inbox-view"
import { MakeList } from "@/components/need-workspace/make-list"
import { ShellPage } from "@/components/shell/shell-page"
import { mockDb } from "@/lib/mock"
import { parseNeedsTab } from "@/lib/shell/nav"
import { cn } from "@/lib/utils"

type NeedsViewProps = {
  tab?: string
}

export const NeedsView = ({ tab }: NeedsViewProps) => {
  const current = parseNeedsTab(tab)
  const pendingCount = mockDb.inbox.length

  return (
    <ShellPage>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="text-[14px] font-medium text-[#5e6c81]">
            <Link href="/today" className="hover:text-primary">
              首页
            </Link>
            {" / 我的需求"}
          </div>
          <h1 className="mt-1 text-[28px] font-semibold tracking-tight">
            我的需求
          </h1>
          <p className="mt-1.5 text-[15px] text-muted-foreground">
            未确认的问题停在待判断。确认后才进入流水线。
          </p>
        </div>
      </div>
      <div className="mb-4 flex w-fit gap-1 rounded-[10px] bg-[#edf1f8] p-[3px]">
        <Link
          href="/needs?tab=pending"
          className={cn(
            "inline-flex h-8 items-center rounded-lg px-3 text-[13px] text-[#536079]",
            current === "pending" &&
              "bg-white font-semibold text-[#131e33] shadow-sm"
          )}
          aria-current={current === "pending" ? "page" : undefined}
        >
          待判断 {pendingCount}
        </Link>
        <Link
          href="/needs?tab=confirmed"
          className={cn(
            "inline-flex h-8 items-center rounded-lg px-3 text-[13px] text-[#536079]",
            current === "confirmed" &&
              "bg-white font-semibold text-[#131e33] shadow-sm"
          )}
          aria-current={current === "confirmed" ? "page" : undefined}
        >
          已确认
        </Link>
      </div>
      {current === "pending" ? <InboxView embedded /> : <MakeList embedded />}
    </ShellPage>
  )
}