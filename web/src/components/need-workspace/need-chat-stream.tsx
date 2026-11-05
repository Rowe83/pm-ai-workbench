"use client"

import Link from "next/link"
import { Button } from "@/components/ui/button"
import { mockDb, type NeedChatMsg } from "@/lib/mock"
import { cn } from "@/lib/utils"

type NeedChatStreamProps = {
  needId: string
  msgs: NeedChatMsg[]
  onAcceptDelta: (index: number) => void
  onRejectDelta: (index: number) => void
}

export const NeedChatStream = ({
  needId,
  msgs,
  onAcceptDelta,
  onRejectDelta,
}: NeedChatStreamProps) => {
  return (
    <div className="min-h-0 flex-1 space-y-3.5 overflow-auto px-4 py-4">
      {msgs.map((msg, index) => {
        if ("role" in msg && msg.role === "sys") {
          return (
            <div
              key={`sys-${index}`}
              className="text-center text-[11.5px] text-muted-foreground"
            >
              {msg.text}
            </div>
          )
        }

        if ("role" in msg && msg.role === "me") {
          return (
            <div key={`me-${index}`} className="flex gap-2.5">
              <div className="grid h-7 w-7 place-items-center rounded-full bg-secondary text-[11px] font-semibold">
                江
              </div>
              <div className="min-w-0 flex-1">
                <div className="mb-1 text-[11.5px] text-muted-foreground">
                  你{msg.at ? ` · ${msg.at}` : ""}
                </div>
                <div className="rounded-xl bg-[#ececee] px-3.5 py-2.5 text-[12.8px] leading-relaxed">
                  {msg.text}
                </div>
              </div>
            </div>
          )
        }

        if ("kind" in msg && msg.kind === "delta") {
          const state = msg.accepted
            ? "已收进结论"
            : msg.rejected
              ? "先不收 · 结论不动"
              : "点 ✓ 才进结论"
          return (
            <div key={`delta-${index}`} className="flex gap-2.5">
              <div className="grid h-7 w-7 place-items-center rounded-full bg-success/10 text-[11px] font-semibold text-success">
                ✓
              </div>
              <div className="min-w-0 flex-1">
                <div className="mb-1 text-[11.5px] text-muted-foreground">
                  结论 · {state}
                </div>
                <div
                  className={cn(
                    "rounded-xl border border-border px-3.5 py-3",
                    msg.accepted && "bg-success/5",
                    msg.rejected && "opacity-60"
                  )}
                >
                  <div className="mb-2 text-[12.5px] font-medium">
                    {msg.decided.length} 条建议已定 · {msg.pending.length} 条还没定
                  </div>
                  <div className="space-y-2">
                    {msg.decided.map((item) => (
                      <div key={item.text} className="flex gap-2 text-[12px]">
                        <span className="h-fit rounded bg-success/10 px-1.5 text-[10.5px] text-success">
                          已定
                        </span>
                        <div>
                          <div className="font-medium">{item.text}</div>
                          <div className="text-[11.5px] text-muted-foreground">
                            依据：{item.basis}
                          </div>
                        </div>
                      </div>
                    ))}
                    {msg.pending.map((item) => (
                      <div key={item.text} className="flex gap-2 text-[12px]">
                        <span className="h-fit rounded bg-warning/10 px-1.5 text-[10.5px] text-warning">
                          待定
                        </span>
                        <div className="font-medium">{item.text}</div>
                      </div>
                    ))}
                  </div>
                  {!msg.accepted && !msg.rejected ? (
                    <div className="mt-3 flex gap-2">
                      <Button
                        type="button"
                        size="sm"
                        className="h-7 text-[12px]"
                        onClick={() => onAcceptDelta(index)}
                      >
                        ✓ 全部收下
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-7 text-[12px]"
                        onClick={() => onRejectDelta(index)}
                      >
                        先不收
                      </Button>
                    </div>
                  ) : null}
                </div>
              </div>
            </div>
          )
        }

        if ("kind" in msg && msg.kind === "proto") {
          return (
            <div key={`proto-${index}`} className="flex gap-2.5">
              <div className="grid h-7 w-7 place-items-center rounded-full bg-muted text-[11px]">
                ▤
              </div>
              <div className="min-w-0 flex-1">
                <div className="mb-1 text-[11.5px] text-muted-foreground">
                  原型 v{msg.version} · {msg.at} · {mockDb.proto.pages.length} 屏
                </div>
                <div className="rounded-xl border border-border px-3.5 py-3">
                  <div className="mb-2 flex flex-wrap gap-2">
                    {mockDb.proto.pages.map((page) => (
                      <div
                        key={page}
                        className="rounded-md border border-border bg-muted px-2 py-3 text-center text-[11px] text-muted-foreground"
                      >
                        {page}
                      </div>
                    ))}
                  </div>
                  <div className="mb-1 text-[12px] font-medium">这次改了什么</div>
                  <div className="space-y-1 text-[12px] text-muted-foreground">
                    {msg.changes.map((change) => (
                      <div key={change}>· {change}</div>
                    ))}
                  </div>
                  {msg.gaps > 0 ? (
                    <div className="mt-2 text-[12px] text-warning">
                      还有 {msg.gaps} 处待确认
                    </div>
                  ) : null}
                  <div className="mt-3 flex gap-2">
                    <Button asChild size="sm" className="h-7 text-[12px]">
                      <Link href={`/design/${needId}`}>打开画布</Link>
                    </Button>
                    <Button asChild variant="outline" size="sm" className="h-7 text-[12px]">
                      <Link href={`/make/${needId}?tab=diagram`}>看图</Link>
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          )
        }

        if ("kind" in msg && msg.kind === "doc") {
          return (
            <div key={`doc-${index}`} className="flex gap-2.5">
              <div className="grid h-7 w-7 place-items-center rounded-full bg-muted text-[11px]">
                ▤
              </div>
              <div className="min-w-0 flex-1">
                <div className="mb-1 text-[11.5px] text-muted-foreground">
                  需求文档 {msg.version} · {msg.at}
                </div>
                <div className="rounded-xl border border-border px-3.5 py-3 text-[12px] text-muted-foreground">
                  <div>· {msg.chapters} 章 / {msg.clauses} 条</div>
                  <div>· 每条都带来源：结论 / 原型元素</div>
                  <div className="mt-3 flex gap-2">
                    <Button asChild size="sm" className="h-7 text-[12px]">
                      <Link href={`/make/${needId}?tab=doc`}>打开文档</Link>
                    </Button>
                    <Button asChild variant="outline" size="sm" className="h-7 text-[12px]">
                      <Link href={`/make/${needId}?tab=pkg`}>打包交付</Link>
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          )
        }

        const text =
          "kind" in msg && msg.kind === "ai"
            ? msg.text
            : "role" in msg
              ? msg.text
              : ""

        return (
          <div key={`ai-${index}`} className="flex gap-2.5">
            <div className="grid h-7 w-7 place-items-center rounded-full bg-muted text-[11px] font-semibold text-muted-foreground">
              AI
            </div>
            <div className="min-w-0 flex-1">
              <div className="mb-1 text-[11.5px] text-muted-foreground">助手</div>
              <div className="rounded-xl bg-muted px-3.5 py-2.5 text-[12.8px] leading-relaxed">
                {text}
              </div>
            </div>
          </div>
        )
      })}
    </div>
  )
}
