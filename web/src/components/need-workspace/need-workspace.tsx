"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { ArtifactPanel } from "@/components/need-workspace/artifact-panel"
import { NeedChatStream } from "@/components/need-workspace/need-chat-stream"
import { appToast } from "@/components/shell/app-toast"
import {
  acceptNeedDelta,
  computeStage,
  finalizeProto,
  mockDb,
  needChatOf,
  nextAction,
  rejectNeedDelta,
  runNeedCommand,
  sendNeedMessage,
  stageLabel,
  type Need,
} from "@/lib/mock"
import { cn } from "@/lib/utils"

type NeedWorkspaceProps = {
  needId: string
}

const COMMANDS = ["生成原型", "改原型", "出文档"] as const

export const NeedWorkspace = ({ needId }: NeedWorkspaceProps) => {
  const router = useRouter()
  const [revision, setRevision] = useState(0)
  const [asideOpen, setAsideOpen] = useState(true)
  const [draft, setDraft] = useState("")

  const need = mockDb.needs.find((item) => item.id === needId)
  void revision

  if (!need) {
    return (
      <div className="mx-auto max-w-[1120px] px-10 py-10">
        <h1 className="text-base font-semibold">需求不存在</h1>
        <Button asChild className="mt-4" size="sm">
          <Link href="/make">回需求池</Link>
        </Button>
      </div>
    )
  }

  if (need.archived) {
    return <ArchivedNeed need={need} />
  }

  const chat = needChatOf(need.id)
  const stage = computeStage(need.id, mockDb)
  const action = nextAction(need.id, mockDb)
  const thread = need.chatId ? mockDb.threads[need.chatId] : undefined
  const bump = () => setRevision((value) => value + 1)

  const handlePrimary = () => {
    if (action.act === "gen-proto") {
      runNeedCommand(need.id, "生成原型")
      bump()
      appToast.success("已生成探索稿")
      return
    }
    if (action.act === "finalize") {
      finalizeProto(need.id)
      bump()
      appToast.success("已定稿", "可继续出文档")
      return
    }
    if (action.act === "gen-doc") {
      runNeedCommand(need.id, "出文档")
      bump()
      appToast.success("已生成需求文档")
      return
    }
    if (action.act === "ui-link") {
      router.push(`/make/${need.id}?tab=ui`)
      return
    }
    if (action.act === "pack" || action.disabled) {
      router.push(`/make/${need.id}?tab=pkg`)
      return
    }
    appToast.info(action.label, "该动作将在后续波次完善")
  }

  const handleSend = () => {
    if (!draft.trim()) return
    sendNeedMessage(need.id, draft)
    setDraft("")
    bump()
  }

  const turns = chat.msgs.filter(
    (msg) => "role" in msg && msg.role === "me"
  ).length

  return (
    <div className="mx-auto max-w-[1280px] px-6 pb-10 pt-7 lg:px-10">
      <div className="mb-4 flex items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="mb-1 text-[12px] text-muted-foreground">
            <Link href="/today" className="hover:text-foreground">
              首页
            </Link>
            {" / "}
            <Link href="/make" className="hover:text-foreground">
              需求池
            </Link>
            {" / "}
            <b className="text-foreground">{need.name}</b>
          </div>
          <h1 className="flex flex-wrap items-center gap-2 text-base font-semibold">
            {need.name}
            <span className="rounded bg-muted px-1.5 text-[10.5px] font-medium text-muted-foreground">
              {stageLabel(stage)}
            </span>
          </h1>
          <p className="mt-1 text-xs text-muted-foreground">
            一条会话管到底 · 更新于 {need.updated}
            {thread ? ` · 来自「${thread.title}」` : ""}
          </p>
        </div>
        <div className="flex shrink-0 gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-[30px]"
            onClick={() => setAsideOpen((open) => !open)}
          >
            {asideOpen ? "收起产物栏" : "展开产物栏"}
          </Button>
          <Button
            type="button"
            size="sm"
            className="h-[30px]"
            onClick={handlePrimary}
            disabled={action.disabled}
          >
            {action.disabled ? "已交付" : action.label}
          </Button>
        </div>
      </div>

      <div
        className={cn(
          "grid items-start gap-3.5",
          asideOpen
            ? "xl:grid-cols-[220px_minmax(0,1fr)_252px]"
            : "xl:grid-cols-[220px_minmax(0,1fr)]"
        )}
      >
        <aside className="rounded-[10px] border border-border bg-background shadow-sm">
          <div className="border-b border-border px-3 py-2.5 text-[12px] font-semibold">
            历史对话{" "}
            <span className="font-normal text-muted-foreground">{turns} 轮</span>
          </div>
          {thread ? (
            <div className="border-b border-border px-3 py-2 text-[11.5px] text-muted-foreground">
              想法来自{" "}
              <Link
                href={`/think/${thread.id}`}
                className="text-foreground hover:underline"
              >
                {thread.title}
              </Link>
            </div>
          ) : null}
          <div className="max-h-[480px] space-y-1 overflow-auto p-2">
            {chat.msgs
              .map((msg, index) => ({ msg, index }))
              .filter(({ msg }) => "role" in msg && msg.role === "me")
              .map(({ msg, index }, turn) => (
                <div
                  key={index}
                  className="rounded-lg px-2.5 py-2 hover:bg-muted"
                >
                  <div className="flex items-center justify-between text-[11.5px]">
                    <b>第 {turn + 1} 轮</b>
                    {"at" in msg && msg.at ? (
                      <span className="text-muted-foreground">{msg.at}</span>
                    ) : null}
                  </div>
                  <div className="mt-1 line-clamp-2 text-[12px] text-muted-foreground">
                    {"text" in msg ? msg.text : ""}
                  </div>
                </div>
              ))}
          </div>
        </aside>

        <section className="flex min-h-[560px] flex-col overflow-hidden rounded-[10px] border border-border bg-background shadow-sm">
          <NeedChatStream
            needId={need.id}
            msgs={chat.msgs}
            onAcceptDelta={(index) => {
              acceptNeedDelta(need.id, index)
              bump()
              appToast.success("已收进结论")
            }}
            onRejectDelta={(index) => {
              rejectNeedDelta(need.id, index)
              bump()
              appToast.info("先不收", "结论未改动")
            }}
          />
          <div className="border-t border-border px-3 py-2.5">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <div className="flex rounded-lg bg-muted p-0.5">
                {COMMANDS.map((command) => (
                  <button
                    key={command}
                    type="button"
                    className="h-7 rounded-md px-2.5 text-[12px] text-muted-foreground hover:bg-background hover:text-foreground"
                    onClick={() => {
                      runNeedCommand(need.id, command)
                      bump()
                    }}
                  >
                    {command}
                  </button>
                ))}
              </div>
              <span className="text-[11.5px] text-muted-foreground">
                不用记命令，直接说「验证码改 4 位」也行
              </span>
            </div>
            <div className="flex items-end gap-2">
              <textarea
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault()
                    handleSend()
                  }
                }}
                rows={1}
                placeholder="接着聊：改需求、改原型、出文档…"
                aria-label="需求会话输入"
                className="min-h-[38px] flex-1 resize-none rounded-xl bg-muted px-3 py-2 text-[12.8px] outline-none focus:bg-background focus:ring-1 focus:ring-foreground"
              />
              <Button
                type="button"
                className="h-[38px] rounded-xl px-4 text-[12.5px]"
                onClick={handleSend}
              >
                发送
              </Button>
            </div>
          </div>
        </section>

        {asideOpen ? (
          <ArtifactPanel need={need} revision={revision} />
        ) : null}
      </div>
    </div>
  )
}

const ArchivedNeed = ({ need }: { need: Need }) => {
  const archive = need.archive

  return (
    <div className="mx-auto max-w-[1120px] px-10 pb-16 pt-[34px]">
      <div className="mb-1 text-[12px] text-muted-foreground">
        <Link href="/make" className="hover:text-foreground">
          需求池
        </Link>
        {" / "}
        {need.name}
      </div>
      <h1 className="flex items-center gap-2 text-base font-semibold">
        {need.name}
        <span className="rounded bg-success/10 px-1.5 text-[10.5px] text-success">
          已交付
        </span>
      </h1>
      <p className="mt-1 text-xs text-muted-foreground">
        {archive?.at ?? need.updated} 交付 · 需求已归档，内容只读
      </p>
      <div className="mt-5 rounded-[10px] border border-border bg-background p-5 shadow-sm">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            ["交付版本", archive?.version ?? "—"],
            ["屏数", `${archive?.pages ?? need.protoPages} 屏`],
            ["需求文档", archive?.doc ?? "—"],
            ["评审人", `${archive?.reviewers ?? 0} 人`],
          ].map(([label, value]) => (
            <div key={label} className="rounded-lg bg-muted px-3 py-3">
              <div className="text-[13px] font-semibold text-foreground">
                {value}
              </div>
              <div className="text-[11.5px] text-muted-foreground">{label}</div>
            </div>
          ))}
        </div>
        {archive?.decided?.length ? (
          <div className="mt-5">
            <h2 className="mb-2 text-[12.5px] font-semibold">当时结论</h2>
            <ul className="space-y-2 text-[12.5px] text-muted-foreground">
              {archive.decided.map((item) => (
                <li key={item.text}>
                  <b className="text-foreground">{item.text}</b>
                  <div className="text-[11.5px]">{item.why}</div>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </div>
  )
}
