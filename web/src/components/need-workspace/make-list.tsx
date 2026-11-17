import Link from "next/link"
import {
  computeStage,
  mockDb,
  nextAction,
  stageLabel,
} from "@/lib/mock"
import { cn } from "@/lib/utils"

export const MakeList = () => {
  const needs = mockDb.needs

  return (
    <div className="w-full min-w-0 flex-1 px-6 pb-16 pt-7 lg:px-10">
      <div className="mb-5 flex items-start justify-between gap-4">
        <div>
          <div className="mb-1 text-[12px] text-muted-foreground">
            <Link href="/today" className="hover:text-foreground">
              首页
            </Link>
            {" / 需求池"}
          </div>
          <h1 className="text-base font-semibold tracking-tight">需求池</h1>
          <p className="mt-1 text-xs text-muted-foreground">
            一条需求一条流水线：聊需求 → 出原型 → 改原型 → 出文档 → 交付。
          </p>
        </div>
        <Link
          href="/think"
          className="inline-flex h-[30px] items-center rounded-[7px] bg-primary px-3 text-[12.5px] font-medium text-primary-foreground"
        >
          ＋ 新建需求
        </Link>
      </div>

      <div className="flex flex-col gap-2">
        {needs.map((need) => {
          const stage = computeStage(need.id, mockDb)
          const action = nextAction(need.id, mockDb)
          const state = mockDb.needStates[need.id]
          const thread = need.chatId ? mockDb.threads[need.chatId] : undefined

          return (
            <Link
              key={need.id}
              href={`/make/${need.id}`}
              className="group flex items-center gap-3.5 rounded-[10px] border border-border bg-background px-4 py-3.5 shadow-sm transition-colors hover:border-[#e2e2e3]"
              aria-label={`${need.name}，${stageLabel(stage)}`}
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 text-[13px] font-medium text-foreground">
                  <span className="truncate">{need.name}</span>
                  <span
                    className={cn(
                      "inline-flex h-[18px] items-center rounded-[5px] px-1.5 text-[10.5px]",
                      stage === 4 || need.archived
                        ? "bg-success/10 text-success"
                        : "bg-muted text-muted-foreground"
                    )}
                  >
                    {stageLabel(stage)}
                  </span>
                  {need.archived ? (
                    <span className="inline-flex h-[18px] items-center rounded-[5px] bg-success/10 px-1.5 text-[10.5px] text-success">
                      归档
                    </span>
                  ) : null}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11.5px] text-muted-foreground">
                  <span>{need.owner}</span>
                  <span>·</span>
                  <span>更新于 {need.updated}</span>
                  <span>·</span>
                  <span>
                    {thread
                      ? `来自对话「${thread.title}」`
                      : "还没有对话"}
                  </span>
                  {state?.protoReady ? (
                    <>
                      <span>·</span>
                      <span>{mockDb.proto.pages.length} 屏原型</span>
                    </>
                  ) : null}
                </div>
              </div>
              <span
                className={cn(
                  "inline-flex h-6 shrink-0 items-center rounded-md px-2 text-[11.5px]",
                  action.disabled || need.archived
                    ? "bg-success/10 text-success"
                    : stage === 0
                      ? "bg-muted text-muted-foreground"
                      : "bg-warning/10 text-warning"
                )}
              >
                {action.disabled || need.archived
                  ? "已交付"
                  : `下一步：${action.label}`}
              </span>
              <span
                className="text-muted-foreground transition-colors group-hover:text-foreground"
                aria-hidden
              >
                →
              </span>
            </Link>
          )
        })}
      </div>
    </div>
  )
}
