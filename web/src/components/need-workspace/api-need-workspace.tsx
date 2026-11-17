"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { ApiError } from "@/lib/api"
import { getNeed, getNeedDecision } from "@/lib/needs"
import type { DecisionApi, DecisionItem, NeedApi } from "@/lib/needs"
import { getThread } from "@/lib/think"
import { cn } from "@/lib/utils"

type ApiNeedWorkspaceProps = {
  needId: string
}

type LoadState = "loading" | "ready" | "not_found" | "error"

const MESSAGE_ID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const itemText = (item: DecisionItem | string): string => {
  if (typeof item === "string") return item
  return item.text ?? ""
}

/** Legacy attach wrote message ids into decided.text; resolve for display. */
const resolveDecidedTexts = async (
  decision: DecisionApi
): Promise<DecisionItem[]> => {
  const raw = decision.decided ?? []
  const needsResolve = raw.some((item) => MESSAGE_ID_RE.test(itemText(item)))
  if (!needsResolve || !decision.thread_id) return raw

  try {
    const thread = await getThread(decision.thread_id)
    const byId = new Map(
      thread.messages.map((message) => [message.id, message.content] as const)
    )
    return raw.map((item) => {
      const text = itemText(item)
      const content = byId.get(text)
      if (!content) return typeof item === "string" ? { text } : item
      return { text: content }
    })
  } catch {
    return raw
  }
}

export const ApiNeedWorkspace = ({ needId }: ApiNeedWorkspaceProps) => {
  const [loadState, setLoadState] = useState<LoadState>("loading")
  const [need, setNeed] = useState<NeedApi | null>(null)
  const [decision, setDecision] = useState<DecisionApi | null>(null)

  useEffect(() => {
    let cancelled = false
    setLoadState("loading")
    setNeed(null)
    setDecision(null)

    const load = async () => {
      try {
        const needData = await getNeed(needId)
        if (cancelled) return
        setNeed(needData)
        try {
          const decisionData = await getNeedDecision(needId)
          const decided = await resolveDecidedTexts(decisionData)
          if (!cancelled) {
            setDecision({ ...decisionData, decided })
          }
        } catch (error) {
          if (
            !(error instanceof ApiError && error.status === 404) &&
            !cancelled
          ) {
            // Decision optional for display; keep need shell
            console.warn("decision load failed", error)
          }
        }
        if (!cancelled) setLoadState("ready")
      } catch (error) {
        if (cancelled) return
        if (error instanceof ApiError && error.status === 404) {
          setLoadState("not_found")
          return
        }
        setLoadState("error")
      }
    }

    void load()
    return () => {
      cancelled = true
    }
  }, [needId])

  if (loadState === "loading") {
    return (
      <div className="w-full min-w-0 flex-1 px-6 py-10 lg:px-10" role="status">
        <p className="text-xs text-muted-foreground">加载需求中…</p>
      </div>
    )
  }

  if (loadState === "not_found" || loadState === "error" || !need) {
    return (
      <div className="w-full min-w-0 flex-1 px-6 py-10 lg:px-10">
        <h1 className="text-base font-semibold">
          {loadState === "not_found" ? "需求不存在" : "需求加载失败"}
        </h1>
        <p className="mt-2 text-xs text-muted-foreground">
          {loadState === "not_found"
            ? `找不到 ${needId}，请回需求池重选。`
            : "无法连接服务，请确认 API 已启动后重试。"}
        </p>
        <Button asChild className="mt-4" size="sm">
          <Link href="/make">回需求池</Link>
        </Button>
      </div>
    )
  }

  const decided = decision?.decided ?? []
  const thinkHref = decision?.thread_id
    ? `/think/${decision.thread_id}`
    : null

  return (
    <div className="flex min-h-0 w-full min-w-0 flex-1 flex-col px-6 pb-6 pt-7 lg:px-10">
      <div className="mb-4 flex shrink-0 items-start justify-between gap-4">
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
              {need.stage_label}
            </span>
          </h1>
          <p className="mt-1 text-xs text-muted-foreground">
            下一步：{need.next_action.label}
            {thinkHref ? (
              <>
                {" · "}
                <Link
                  href={thinkHref}
                  className="underline-offset-2 hover:underline"
                >
                  回聊需求
                </Link>
              </>
            ) : null}
          </p>
        </div>
      </div>

      <div
        className={cn(
          "grid min-h-0 flex-1 grid-cols-1 gap-3.5",
          "lg:grid-cols-[minmax(0,1fr)_280px]"
        )}
      >
        <section
          className="min-w-0 rounded-[10px] border border-border bg-background p-4 shadow-sm"
          aria-label="结论初稿"
        >
          <h2 className="text-[13px] font-semibold text-foreground">
            {decision?.title ?? "结论"}
          </h2>
          <p className="mt-1 text-[12px] text-muted-foreground">
            由聊需求挑点生成的初稿。原型 / 文档等命令仍走后续波次。
          </p>
          {decided.length === 0 ? (
            <p className="mt-4 text-[12.5px] text-muted-foreground">
              还没有已定结论条目。
            </p>
          ) : (
            <ul className="mt-4 space-y-2">
              {decided.map((item, index) => {
                const text = itemText(item)
                return (
                  <li
                    key={`${text}-${index}`}
                    className="rounded-lg bg-muted px-3 py-2 text-[12.8px] leading-relaxed whitespace-pre-wrap text-foreground"
                  >
                    {text || `条目 ${index + 1}`}
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        <aside
          className="min-w-0 rounded-[10px] border border-border bg-background p-4 shadow-sm lg:min-w-[280px]"
          aria-label="需求状态"
        >
          <h2 className="text-[13px] font-semibold">状态</h2>
          <dl className="mt-3 space-y-2 text-[12px] text-muted-foreground">
            <div className="flex justify-between gap-2">
              <dt>阶段</dt>
              <dd className="text-foreground">{need.stage_label}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt>有结论</dt>
              <dd className="text-foreground">
                {need.has_decision ? "是" : "否"}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt>业务线</dt>
              <dd className="text-foreground">
                {need.biz_name ?? need.biz_code ?? "未指定"}
              </dd>
            </div>
          </dl>
          <Button asChild variant="outline" size="sm" className="mt-4 w-full">
            <Link href="/make">回需求池</Link>
          </Button>
        </aside>
      </div>
    </div>
  )
}
