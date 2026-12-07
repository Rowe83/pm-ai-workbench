import { mockDb } from "@/lib/mock"
import { ShellPage } from "@/components/shell/shell-page"
import { ContinueList } from "@/components/today/continue-list"
import { Greeting } from "@/components/today/greeting"
import { TodoList } from "@/components/today/todo-list"
import { ToolShelf } from "@/components/today/tool-shelf"

export const TodayView = () => {
  const { stats } = mockDb.today

  return (
    <ShellPage>
      <Greeting pending={stats.pending} drafts={stats.drafts} />
      <ToolShelf />
      <div className="grid grid-cols-1 items-start gap-[22px] lg:grid-cols-2">
        <ContinueList />
        <TodoList />
      </div>
    </ShellPage>
  )
}
