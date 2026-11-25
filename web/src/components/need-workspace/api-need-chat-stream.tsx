"use client"

import Link from "next/link"
import type { NeedMessageApi } from "@/lib/needs"

type ApiNeedChatStreamProps = {
  needId: string
  messages: NeedMessageApi[]
}

export const ApiNeedChatStream = ({
  needId,
  messages,
}: ApiNeedChatStreamProps) => {
  return (
    <div className="min-h-0 flex-1 space-y-3.5 overflow-auto px-4 py-4">
      {messages.map((message) => {
        if (message.role === "system") {
          return (
            <div
              key={message.id}
              className="text-center text-[11.5px] text-muted-foreground"
            >
              {message.content}
            </div>
          )
        }

        if (message.role === "user") {
          return (
            <div key={message.id} className="flex gap-2.5">
              <div className="grid h-7 w-7 place-items-center rounded-full bg-secondary text-[11px] font-semibold">
                你
              </div>
              <div className="min-w-0 flex-1">
                <div className="mb-1 text-[11.5px] text-muted-foreground">
                  你
                </div>
                <div className="rounded-xl bg-[#ececee] px-3.5 py-2.5 text-[12.8px] leading-relaxed whitespace-pre-wrap">
                  {message.content}
                </div>
              </div>
            </div>
          )
        }

        if (message.role === "assistant") {
          return (
            <div key={message.id} className="flex gap-2.5">
              <div className="grid h-7 w-7 place-items-center rounded-full bg-muted text-[11px] font-semibold text-muted-foreground">
                AI
              </div>
              <div className="min-w-0 flex-1">
                <div className="mb-1 text-[11.5px] text-muted-foreground">
                  助手
                </div>
                <div className="rounded-xl bg-muted px-3.5 py-2.5 text-[12.8px] leading-relaxed whitespace-pre-wrap">
                  {message.content}
                </div>
              </div>
            </div>
          )
        }

        if (message.role === "proto") {
          return (
            <div key={message.id} className="flex gap-2.5">
              <div className="grid h-7 w-7 place-items-center rounded-full bg-muted text-[11px]">
                ▤
              </div>
              <div className="min-w-0 flex-1">
                <div className="mb-1 flex items-center gap-2 text-[11.5px] text-muted-foreground">
                  <span>原型</span>
                  <Link
                    href={`/design/${needId}`}
                    className="font-medium text-foreground underline-offset-2 hover:underline"
                  >
                    打开画布
                  </Link>
                </div>
                <div className="rounded-xl border border-border px-3.5 py-3 text-[12.8px] leading-relaxed whitespace-pre-wrap text-foreground">
                  {message.content}
                </div>
              </div>
            </div>
          )
        }

        if (message.role === "doc") {
          return (
            <div key={message.id} className="flex gap-2.5">
              <div className="grid h-7 w-7 place-items-center rounded-full bg-muted text-[11px]">
                ▤
              </div>
              <div className="min-w-0 flex-1">
                <div className="mb-1 text-[11.5px] text-muted-foreground">
                  文档 · 待接入
                </div>
                <div className="rounded-xl border border-border px-3.5 py-3 text-[12.8px] leading-relaxed whitespace-pre-wrap text-foreground">
                  {message.content}
                </div>
              </div>
            </div>
          )
        }

        return null
      })}
    </div>
  )
}