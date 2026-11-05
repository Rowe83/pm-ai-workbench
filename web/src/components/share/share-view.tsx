"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { PhoneStage } from "@/components/proto-canvas/phone-stage"
import { appToast } from "@/components/shell/app-toast"
import {
  getNeedState,
  mockDb,
  needDecisionOf,
  needName,
  type ShareComment,
} from "@/lib/mock"
import { buildProtoDocument } from "@/lib/proto"
import { cn } from "@/lib/utils"

type ShareViewProps = {
  needId: string
}

const CLAUSES = [
  { id: "3.1", text: "手机号 11 位，失焦校验" },
  { id: "3.2", text: "验证码 6 位 / 60 秒有效" },
  { id: "3.3", text: "错误提示四类文案" },
  { id: "3.4", text: "双字段校验通过才可点登录" },
]

export const ShareView = ({ needId }: ShareViewProps) => {
  const router = useRouter()
  const state = getNeedState(needId, mockDb)
  const decision = needDecisionOf(needId)
  const doc = buildProtoDocument(needId)
  const changes = (
    state.changes.length
      ? state.changes
      : mockDb.needStates.d1?.changes ?? []
  ).slice(0, 3)

  const [comments, setComments] = useState<ShareComment[]>([])
  const [sheetOpen, setSheetOpen] = useState(false)
  const [draft, setDraft] = useState("")

  const handleCommentSave = () => {
    const text = draft.trim()
    if (!text) {
      appToast.info("先写留言")
      return
    }
    const comment: ShareComment = {
      id: `cmt-${Date.now()}`,
      text,
      at: "刚刚",
      by: "访客",
    }
    setComments((current) => [comment, ...current])
    setDraft("")
    setSheetOpen(false)
    appToast.success("留言已提交", "可转为变更项（Mock）")
  }

  return (
    <div className="flex min-h-dvh flex-col bg-[#f7f7f8]">
      <header className="flex flex-wrap items-center gap-3 border-b border-border bg-background px-4 py-2.5">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-7"
          onClick={() => router.back()}
        >
          ← 返回
        </Button>
        <span
          className="grid h-6 w-6 place-items-center rounded-[7px] bg-gradient-to-br from-[#5b5bea] to-[#8b7bf5] text-[10px] font-bold text-white"
          aria-hidden
        >
          PM
        </span>
        <div>
          <div className="text-[12.8px] font-medium">
            {needName(needId)} · 交互说明
          </div>
          <div className="text-[11px] text-muted-foreground">
            免登录可查看 · 有评论权限、无编辑权限
          </div>
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <span
            className={cn(
              "rounded px-1.5 text-[10.5px] font-medium",
              state.pkgReady
                ? "bg-muted text-muted-foreground"
                : "bg-warning/10 text-warning"
            )}
          >
            {state.pkgReady ? "交付包 v1" : "探索稿快照"}
          </span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-7"
            onClick={() =>
              appToast.info("添加标注", "点击稿子任意位置即可留言（Mock）")
            }
          >
            添加标注
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-7"
            onClick={() =>
              appToast.info(
                state.pkgReady ? "开始下载" : "探索稿不可打包",
                state.pkgReady ? "Mock：无真实文件" : "请先定稿并打包"
              )
            }
          >
            下载交付包
          </Button>
        </div>
      </header>

      <div className="mx-auto grid w-full max-w-[1100px] flex-1 grid-cols-1 gap-4 p-4 lg:grid-cols-2">
        <div className="space-y-4">
          <div className="grid place-items-center rounded-xl border border-border bg-background p-7">
            {doc ? (
              <PhoneStage
                doc={doc}
                pageIndex={0}
                uiState="default"
                lofi={false}
                selectedElementId={null}
                onSelect={() => undefined}
              />
            ) : (
              <p className="text-[12.5px] text-muted-foreground">
                还没有原型可预览 ·{" "}
                <Link href={`/make/${needId}`} className="underline">
                  回工作区
                </Link>
              </p>
            )}
          </div>
          <section className="rounded-xl border border-border bg-background p-4">
            <h2 className="text-[13px] font-medium">
              结论摘要{" "}
              <span className="text-muted-foreground">
                {decision
                  ? `${decision.decided.length} 条已定`
                  : "还没有结论"}
              </span>
            </h2>
            <div className="mt-2 space-y-1 text-[12.2px] leading-relaxed text-muted-foreground">
              {decision ? (
                decision.decided.slice(0, 3).map((item) => (
                  <div key={item.text}>· {item.text}</div>
                ))
              ) : (
                <div>还没有结论</div>
              )}
              {decision?.rejected.length ? (
                <div className="pt-2 text-[11.5px]">
                  否掉：{decision.rejected.map((row) => row.text).join("、")}
                </div>
              ) : null}
            </div>
          </section>
        </div>

        <div className="space-y-4">
          <section className="rounded-xl border border-border bg-background">
            <div className="flex items-center justify-between border-b border-border px-4 py-3">
              <h2 className="text-[13px] font-medium">文档条款对照</h2>
              <button
                type="button"
                className="text-[12px] text-primary underline"
                onClick={() => setSheetOpen(true)}
              >
                写留言
              </button>
            </div>
            <ul className="divide-y divide-border px-4">
              {CLAUSES.map((clause) => (
                <li key={clause.id} className="flex gap-3 py-3 text-[12.2px]">
                  <span className="w-8 shrink-0 font-medium text-muted-foreground">
                    {clause.id}
                  </span>
                  <span>{clause.text}</span>
                </li>
              ))}
            </ul>
            {comments.length ? (
              <div className="border-t border-border px-4 py-3">
                <div className="mb-2 text-[11.5px] font-medium text-muted-foreground">
                  留言
                </div>
                <ul className="space-y-2">
                  {comments.map((comment) => (
                    <li
                      key={comment.id}
                      className="rounded-md bg-muted px-2.5 py-2 text-[12px]"
                    >
                      {comment.text}
                      <div className="mt-1 text-[11px] text-muted-foreground">
                        {comment.by} · {comment.at}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </section>

          <section className="rounded-xl border border-border bg-background p-4">
            <h2 className="text-[13px] font-medium">最近变更</h2>
            <ul className="mt-2 space-y-2">
              {(changes.length
                ? changes
                : [
                    {
                      id: "seed",
                      text: "验证码位数 6 → 4",
                      kind: "改",
                      scope: "原型",
                      time: "今天",
                      by: "小江",
                    },
                  ]
              ).map((change) => (
                <li
                  key={change.id}
                  className="flex gap-2 rounded-md border border-border px-3 py-2 text-[12px]"
                >
                  <span className="rounded bg-muted px-1.5 text-[10.5px]">
                    {change.kind}
                  </span>
                  <div>
                    <div>{change.text}</div>
                    <div className="text-[11px] text-muted-foreground">
                      {change.scope} · {change.time}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-[11.5px] text-muted-foreground">
              研发留言可直接转为变更项
            </p>
          </section>
        </div>
      </div>

      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent>
          <SheetHeader>
            <SheetTitle>写留言</SheetTitle>
          </SheetHeader>
          <Input
            className="mt-4"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder="例如：错误态文案再短一点"
            aria-label="留言内容"
          />
          <div className="mt-4 flex gap-2">
            <Button type="button" size="sm" onClick={handleCommentSave}>
              提交并转变更项
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setSheetOpen(false)}
            >
              取消
            </Button>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  )
}
