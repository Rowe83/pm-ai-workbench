"use client"

import Link from "next/link"
import { useEffect, useMemo, useState } from "react"
import { appToast } from "@/components/shell/app-toast"
import { ApiError } from "@/lib/api"
import { mockDb } from "@/lib/mock"
import {
  deleteNeed,
  listNeeds,
  mergeMakeListRows,
  mockNeedToRow,
  needDeleteFeedback,
  type MakeListRow,
  type NeedApi,
} from "@/lib/needs"
import { EmptyState } from "@/components/shell/empty-state"
import { MakeListItem } from "./make-list-row"

type LoadState = "loading" | "ready" | "error"

const LOAD_ERROR_TEXT = "需求列表加载失败，请确认 API 已启动后重试"
const DELETE_CONFIRM_TEXT =
  "删除后不可恢复，原型与文档将一并删除；来源会话会保留。"

type MakeListProps = {
  embedded?: boolean
}

export const MakeList = ({ embedded = false }: MakeListProps) => {
  const [includeArchived, setIncludeArchived] = useState(false)
  const [apiItems, setApiItems] = useState<NeedApi[]>([])
  const [loadState, setLoadState] = useState<LoadState>("loading")
  const [errorText, setErrorText] = useState("")
  const [reloadKey, setReloadKey] = useState(0)
  const [deletingId, setDeletingId] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    setLoadState("loading")
    listNeeds({ archived: includeArchived ? undefined : false })
      .then((data) => {
        if (cancelled) return
        setApiItems(data.items)
        setErrorText("")
        setLoadState("ready")
      })
      .catch((error: unknown) => {
        if (cancelled) return
        setApiItems([])
        setErrorText(
          error instanceof ApiError && error.detail
            ? `${LOAD_ERROR_TEXT}（${error.detail}）`
            : LOAD_ERROR_TEXT
        )
        setLoadState("error")
      })
    return () => {
      cancelled = true
    }
  }, [includeArchived, reloadKey])

  const rows = useMemo(
    () =>
      mergeMakeListRows(
        apiItems,
        mockDb.needs.map((need) => mockNeedToRow(need, mockDb)),
        { includeArchived }
      ),
    [apiItems, includeArchived]
  )

  const handleToggleArchived = () => {
    setIncludeArchived((prev) => !prev)
  }

  const handleDeleteNeed = async (row: MakeListRow) => {
    if (!row.deletable || row.demo || deletingId) return
    if (!window.confirm(DELETE_CONFIRM_TEXT)) return
    setDeletingId(row.id)
    try {
      await deleteNeed(row.id)
      setApiItems((prev) => prev.filter((item) => item.id !== row.id))
      appToast.success("已删除需求")
    } catch (error) {
      const feedback = needDeleteFeedback(error)
      if (feedback.shouldRefresh) {
        appToast.info(feedback.title)
        setReloadKey((prev) => prev + 1)
        return
      }
      appToast.error(feedback.title, feedback.description ?? "请稍后重试")
    } finally {
      setDeletingId(null)
    }
  }

  const resolveOwner = (id: string, demo: boolean) => {
    if (demo) return mockDb.needs.find((need) => need.id === id)?.owner ?? ""
    return apiItems.find((item) => item.id === id)?.owner_id ?? ""
  }

  const resolveProtoPages = (id: string, demo: boolean) => {
    if (!demo) return null
    return mockDb.needStates[id]?.protoReady ? mockDb.proto.pages.length : null
  }

  const outerClassName = embedded
    ? "w-full min-w-0"
    : "w-full min-w-0 flex-1 px-6 pb-16 pt-7 lg:px-10"

  return (
    <div className={outerClassName}>
      <div
        className={
          embedded
            ? "mb-4 flex items-center justify-end gap-2"
            : "mb-5 flex items-start justify-between gap-4"
        }
      >
        {!embedded ? (
          <div>
            <div className="mb-1 text-[12px] text-muted-foreground">
              <Link href="/today" className="hover:text-foreground">
                首页
              </Link>
              {" / 已确认"}
            </div>
            <h1 className="text-base font-semibold tracking-tight">已确认</h1>
            <p className="mt-1 text-xs text-muted-foreground">
              一条需求一条流水线：聊需求 → 出原型 → 改原型 → 出文档 → 交付。
            </p>
          </div>
        ) : null}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleToggleArchived}
            aria-pressed={includeArchived}
            className="inline-flex h-[30px] items-center rounded-[7px] border border-border bg-background px-3 text-[12.5px] text-muted-foreground hover:text-foreground aria-pressed:text-foreground"
          >
            {includeArchived ? "隐藏归档" : "显示归档"}
          </button>
          <Link
            href="/think"
            className="inline-flex h-[30px] items-center rounded-[7px] bg-primary px-3 text-[12.5px] font-medium text-primary-foreground"
          >
            ＋ 新建需求
          </Link>
        </div>
      </div>

      {loadState === "loading" ? (
        <p className="mb-2 text-xs text-muted-foreground" role="status">
          加载中…
        </p>
      ) : null}
      {loadState === "error" ? (
        <EmptyState
          title="加载失败，请稍后重试"
          description={errorText}
          actionLabel="重试"
          onAction={() => setReloadKey((prev) => prev + 1)}
          className="py-12"
        />
      ) : null}

      {loadState === "ready" && rows.length === 0 ? (
        <EmptyState
          title="还没有需求"
          description="从一次聊需求开始，形成决策后再进入原型与文档。"
          actionLabel="去聊需求"
          actionHref="/think"
        />
      ) : null}

      <div className="flex flex-col gap-2">
        {rows.map((row) => (
          <MakeListItem
            key={row.id}
            row={row}
            owner={resolveOwner(row.id, row.demo)}
            protoPageCount={resolveProtoPages(row.id, row.demo)}
            onDelete={(target) => void handleDeleteNeed(target)}
          />
        ))}
      </div>
    </div>
  )
}
