import Link from "next/link"
import { Inbox, PencilLine, Unplug } from "lucide-react"
import { mockDb, type DotTone } from "@/lib/mock"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

const toneBg: Record<DotTone, string> = {
  brand: "bg-secondary text-foreground",
  amber: "bg-warning/10 text-warning",
  red: "bg-destructive/10 text-destructive",
  gray: "bg-muted text-muted-foreground",
  green: "bg-success/10 text-success",
}

const todoIcon = (id: string) => {
  if (id.includes("inbox")) return Inbox
  if (id.includes("decision")) return PencilLine
  return Unplug
}

export const TodoList = () => {
  const items = mockDb.today.todo

  return (
    <section aria-labelledby="today-todo">
      <h2
        id="today-todo"
        className="mb-2.5 text-[12.5px] font-semibold text-foreground"
      >
        等我处理
      </h2>
      <div className="rounded-[10px] border border-border bg-background shadow-sm">
        <ul className="p-1.5">
          {items.map((item) => {
            const Icon = todoIcon(item.id)
            return (
              <li key={item.id}>
                <Link
                  href={item.href}
                  className="group flex items-center gap-2.5 rounded-[9px] px-3 py-2.5 transition-colors hover:bg-muted"
                  aria-label={`${item.title}，${item.act}`}
                >
                  <span
                    className={cn(
                      "grid h-8 w-8 shrink-0 place-items-center rounded-lg",
                      toneBg[item.tone]
                    )}
                    aria-hidden
                  >
                    <Icon className="h-4 w-4 stroke-[1.4]" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[12.8px] font-medium text-foreground">
                      {item.title}
                    </div>
                    <div className="mt-0.5 truncate text-[11.5px] text-muted-foreground">
                      {item.sub}
                    </div>
                  </div>
                  <Button
                    asChild
                    variant="outline"
                    size="sm"
                    className="h-7 shrink-0 rounded-md px-2.5 text-[12px]"
                  >
                    <span>{item.act}</span>
                  </Button>
                </Link>
              </li>
            )
          })}
        </ul>
      </div>
    </section>
  )
}
