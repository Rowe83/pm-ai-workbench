import Link from "next/link"
import {
  computeStage,
  mockDb,
  nextAction,
  stageLabel,
  type StageIndex,
} from "@/lib/mock"
import { cn } from "@/lib/utils"

const dotClass = (stage: StageIndex) => {
  if (stage >= 3) return "bg-success"
  if (stage >= 2) return "bg-foreground"
  return "bg-warning"
}

export const ContinueList = () => {
  const items = mockDb.today.continueList

  return (
    <section aria-labelledby="today-continue">
      <h2
        id="today-continue"
        className="mb-2.5 text-[12.5px] font-semibold text-foreground"
      >
        继续
      </h2>
      <div className="rounded-[10px] border border-border bg-background shadow-sm">
        <ul className="p-1.5">
          {items.map((item) => {
            const stage = computeStage(item.id, mockDb)
            const action = nextAction(item.id, mockDb)
            const nextText =
              stage === 4 || action.disabled
                ? "已交付"
                : `下一步：${action.label}`

            return (
              <li key={item.id}>
                <Link
                  href={`/make/${item.id}`}
                  className="group flex items-center gap-2.5 rounded-[9px] px-3 py-3 transition-colors hover:bg-muted"
                  aria-label={`${item.name}，${stageLabel(stage)}，${nextText}`}
                >
                  <span
                    className={cn("h-2 w-2 shrink-0 rounded-full", dotClass(stage))}
                    aria-hidden
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-[13px] font-medium text-foreground">
                      <span className="truncate">{item.name}</span>
                      <span
                        className={cn(
                          "inline-flex h-[18px] items-center rounded-[5px] px-1.5 text-[10.5px]",
                          stage === 4
                            ? "bg-success/10 text-success"
                            : "bg-muted text-muted-foreground"
                        )}
                      >
                        {stageLabel(stage)}
                      </span>
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11.5px] text-muted-foreground">
                      <span>{nextText}</span>
                      <span aria-hidden>·</span>
                      <span>{item.time}</span>
                    </div>
                  </div>
                  <span
                    className="text-muted-foreground transition-colors group-hover:text-foreground"
                    aria-hidden
                  >
                    →
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
      </div>
    </section>
  )
}
