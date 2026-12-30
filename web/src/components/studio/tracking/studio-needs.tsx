"use client"

import { useEffect, useRef, useState } from "react"
import { ChevronRight, Search } from "lucide-react"
import { Button } from "@/components/ui/button"
import type { NeedRow, Page } from "@/lib/studio/generated"
import { cn } from "@/lib/utils"
import {
  NEEDS_TABS,
  applyTab,
  buildNeedsListParams,
  filterRowsForScope,
  formatUpdatedAt,
  parseNeedsSearch,
  serializeNeedsSearch,
  stageLabel,
  tabForNeedsQuery,
  type NeedsQuery,
  type NeedsTab,
} from "@/components/studio/tracking/tracking-logic"
import type { StudioErrorLike, StudioNeedsProps } from "@/components/studio/tracking/types"

const SCROLL_KEY = "studio.needs.scrollTop"

const saveScroll = (top: number) => {
  try {
    window.sessionStorage.setItem(SCROLL_KEY, String(top))
  } catch {
    // storage can be unavailable in private mode
  }
}

const restoreScroll = (): number => {
  try {
    const value = Number(window.sessionStorage.getItem(SCROLL_KEY))
    return Number.isFinite(value) && value > 0 ? value : 0
  } catch {
    return 0
  }
}

const syncBrowserUrl = (query: NeedsQuery) => {
  if (typeof window === "undefined") return
  const search = serializeNeedsSearch(query)
  const next = `${window.location.pathname}${search ? `?${search}` : ""}${window.location.hash}`
  try {
    window.history.replaceState(window.history.state, "", next)
  } catch {
    // ignore history failures in embedded webviews
  }
}

const errorMessage = (error: unknown): string => {
  if (typeof error === "object" && error !== null) {
    const message = (error as { message?: unknown }).message
    if (typeof message === "string" && message.trim()) return message
  }
  return "需求列表加载失败"
}

const STAGE_TONE: Record<NeedRow["stage"], string> = {
  draft: "bg-muted text-muted-foreground",
  review: "bg-accent text-accent-foreground",
  developing: "bg-primary/10 text-primary",
  testing: "bg-warning/15 text-warning",
  released: "bg-success/15 text-success",
  unknown: "bg-muted text-muted-foreground",
}

export const StudioNeeds = ({
  page,
  initialQuery,
  loading,
  error,
  timeZone,
  service,
  syncUrl = false,
  onQueryChange,
  onOpenNeed,
  onOpenPending,
  onRetry,
  onLoadMore,
  className,
}: StudioNeedsProps) => {
  const controlled = page !== undefined
  const initializerRef = useRef<Partial<NeedsQuery> | null | undefined>(initialQuery)
  const [query, setQuery] = useState<NeedsQuery>(() =>
    buildInitialQuery(initialQuery)
  )
  const [remotePage, setRemotePage] = useState<Page<NeedRow> | null>(null)
  const [remoteLoading, setRemoteLoading] = useState(false)
  const [remoteError, setRemoteError] = useState<StudioErrorLike | null>(null)
  const [reloadNonce, setReloadNonce] = useState(0)
  const [loadingMore, setLoadingMore] = useState(false)
  const scrollRef = useRef<HTMLElement>(null)
  const urlSyncedRef = useRef(false)

  useEffect(() => {
    if (!syncUrl || typeof window === "undefined" || urlSyncedRef.current) return
    urlSyncedRef.current = true
    if (initializerRef.current) return
    const parsed = parseNeedsSearch(window.location.search)
    setQuery(parsed)
  }, [syncUrl])

  useEffect(() => {
    if (!syncUrl) return
    syncBrowserUrl(query)
  }, [syncUrl, query])

  useEffect(() => {
    const node = scrollRef.current
    if (!node || typeof window === "undefined") return
    const top = restoreScroll()
    if (top > 0) node.scrollTop = top
  }, [])

  useEffect(() => {
    if (controlled || !service) return
    let cancelled = false
    setRemoteLoading(true)
    setRemoteError(null)
    service
      .listNeeds(buildNeedsListParams(query))
      .then((result) => {
        if (cancelled) return
        setRemotePage(result)
      })
      .catch((err) => {
        if (cancelled) return
        setRemoteError({ message: errorMessage(err) })
      })
      .finally(() => {
        if (!cancelled) setRemoteLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [
    controlled,
    service,
    query.scope,
    query.stage,
    query.q,
    query.bizCode,
    query.cursor,
    reloadNonce,
  ])

  const activePage = controlled ? page : remotePage
  const activeLoading = controlled ? Boolean(loading) : remoteLoading
  const activeError = controlled ? error ?? null : remoteError
  const rows = filterRowsForScope(activePage?.items ?? [], query.scope)
  const activeTab = tabForNeedsQuery(query)
  const nextCursor = activePage?.nextCursor ?? null
  const canLoadMore = Boolean(nextCursor) && (controlled ? Boolean(onLoadMore) : Boolean(service))

  const commitQuery = (next: NeedsQuery) => {
    setQuery(next)
    onQueryChange?.(next)
  }

  const handleTab = (tab: NeedsTab) => {
    commitQuery(applyTab(query, tab))
  }

  const handleSearch = (value: string) => {
    commitQuery({ ...query, q: value, cursor: null })
  }

  const handleRetry = () => {
    if (!controlled && service) {
      setReloadNonce((value) => value + 1)
      return
    }
    onRetry?.()
  }

  const openNeed = (needId: string) => {
    saveScroll(scrollRef.current?.scrollTop ?? 0)
    onOpenNeed?.(needId)
  }

  const handleLoadMore = async () => {
    if (!canLoadMore || loadingMore) return
    if (controlled) {
      onLoadMore?.()
      return
    }
    if (!service || !nextCursor) return
    setLoadingMore(true)
    try {
      const result = await service.listNeeds(
        buildNeedsListParams({ ...query, cursor: nextCursor })
      )
      setRemotePage((previous) => ({
        items: [...(previous?.items ?? []), ...result.items],
        nextCursor: result.nextCursor ?? null,
      }))
    } catch (err) {
      setRemoteError({ message: errorMessage(err) })
    } finally {
      setLoadingMore(false)
    }
  }

  return (
    <section
      ref={scrollRef}
      data-testid="studio-needs"
      aria-label="我的需求"
      className={cn("h-full min-h-0 overflow-auto bg-background", className)}
      onScroll={(event) => saveScroll(event.currentTarget.scrollTop)}
    >
      <div className="mx-auto w-full max-w-[1180px] px-4 py-5 md:px-8 md:py-8">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <h1 className="text-[22px] font-bold tracking-tight">我的需求</h1>
            {onOpenPending ? (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={onOpenPending}
              >
                待判断
              </Button>
            ) : null}
          </div>
          <div className="relative flex w-full items-center md:w-[320px]">
            <Search
              className="pointer-events-none absolute left-3 size-4 text-muted-foreground"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="搜索需求"
              placeholder="搜索需求、所属系统"
              value={query.q}
              onChange={(event) => handleSearch(event.target.value)}
              className="h-10 w-full rounded-[10px] border border-border bg-white pl-9 pr-3 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20"
            />
          </div>
        </header>

        <div
          role="tablist"
          aria-label="需求阶段"
          className="mt-5 flex gap-1.5 overflow-x-auto pb-1"
        >
          {NEEDS_TABS.map((item) => {
            const selected = activeTab === item.tab
            return (
              <button
                key={item.tab}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => handleTab(item.tab)}
                className={cn(
                  "flex-none rounded-full px-3.5 py-1.5 text-[13px] font-medium transition",
                  selected
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground"
                )}
              >
                {item.label}
              </button>
            )
          })}
        </div>

        {activeError ? (
          <div
            role="alert"
            className="mt-4 flex items-center justify-between gap-3 rounded-[11px] border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm"
          >
            <span>{activeError.message}</span>
            {onRetry || service ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleRetry}
              >
                重试
              </Button>
            ) : null}
          </div>
        ) : null}

        <div className="mt-4 overflow-hidden rounded-[14px] border border-border bg-card shadow-sm">
          <table className="w-full border-collapse text-left text-sm">
            <thead className="bg-[#f6f8fc] text-[12.5px] text-muted-foreground">
              <tr className="border-b border-border">
                <th className="px-4 py-3 font-medium">需求名称</th>
                <th className="hidden md:table-cell px-4 py-3 font-medium">
                  所属系统
                </th>
                <th className="px-4 py-3 font-medium">当前阶段</th>
                <th className="hidden md:table-cell px-4 py-3 font-medium">
                  负责人
                </th>
                <th className="hidden md:table-cell px-4 py-3 font-medium">
                  最近更新
                </th>
                <th className="hidden md:table-cell w-8 px-3 py-3" aria-hidden="true" />
              </tr>
            </thead>
            <tbody>
              {activeLoading && rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-12 text-center text-muted-foreground"
                  >
                    加载中…
                  </td>
                </tr>
              ) : activeError && rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-12 text-center text-muted-foreground"
                  >
                    加载失败，请重试
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-12 text-center text-muted-foreground"
                  >
                    没有符合条件的需求
                  </td>
                </tr>
              ) : (
                rows.map((row) => (
                  <tr
                    key={row.needId}
                    data-testid="need-row"
                    data-need-id={row.needId}
                    onClick={() => openNeed(row.needId)}
                    className="cursor-pointer border-b border-border/70 transition last:border-b-0 hover:bg-accent/50"
                  >
                    <td className="px-4 py-3.5">
                      <button
                        type="button"
                        aria-label={`打开需求：${row.name}`}
                        onClick={(event) => {
                          event.stopPropagation()
                          openNeed(row.needId)
                        }}
                        className="flex flex-wrap items-center gap-2 text-left font-medium text-foreground hover:text-primary"
                      >
                        <span>{row.name}</span>
                        {row.hasNewDraft ? (
                          <span
                            data-testid="new-draft-badge"
                            className="rounded-full bg-warning/15 px-2 py-0.5 text-[11px] font-medium text-warning"
                          >
                            有新草稿
                          </span>
                        ) : null}
                      </button>
                    </td>
                    <td className="hidden md:table-cell px-4 py-3.5 text-muted-foreground">
                      {row.bizName ?? row.bizCode ?? "—"}
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        data-testid="need-stage"
                        className={cn(
                          "inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-[12px] font-medium",
                          STAGE_TONE[row.stage] ?? "bg-muted text-muted-foreground"
                        )}
                      >
                        {stageLabel(row.stage, row.stageSource)}
                      </span>
                    </td>
                    <td className="hidden md:table-cell px-4 py-3.5 text-muted-foreground">
                      {row.ownerName}
                    </td>
                    <td className="hidden md:table-cell whitespace-nowrap px-4 py-3.5 text-muted-foreground">
                      {formatUpdatedAt(row.updatedAt, timeZone)}
                    </td>
                    <td className="hidden md:table-cell px-3 py-3.5 text-muted-foreground">
                      <ChevronRight className="size-4" aria-hidden="true" />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {canLoadMore ? (
          <div className="mt-4 flex justify-center">
            <Button
              type="button"
              variant="outline"
              disabled={loadingMore || activeLoading}
              onClick={() => {
                void handleLoadMore()
              }}
            >
              {loadingMore ? "加载中…" : "加载更多"}
            </Button>
          </div>
        ) : null}
      </div>
    </section>
  )
}

const buildInitialQuery = (
  input: Partial<NeedsQuery> | null | undefined
): NeedsQuery => {
  const normalized = queryFromInput(input)
  return normalized
}

const queryFromInput = (
  input: Partial<NeedsQuery> | null | undefined
): NeedsQuery => {
  const { normalizeNeedsQuery } = requireNeedsQueryNormalizer()
  return normalizeNeedsQuery(input)
}

const requireNeedsQueryNormalizer = () => ({
  normalizeNeedsQuery: (input?: Partial<NeedsQuery> | null): NeedsQuery => {
    const scope = input?.scope === "drafts" ? "drafts" : "tracked"
    const allowed = new Set([
      "review",
      "developing",
      "testing",
      "released",
      "unknown",
    ])
    const stage =
      scope === "tracked" &&
      input?.stage &&
      allowed.has(input.stage as string)
        ? input.stage
        : null
    const q = typeof input?.q === "string" ? input.q.trim() : ""
    const bizCode =
      typeof input?.bizCode === "string" && input.bizCode.trim()
        ? input.bizCode.trim()
        : null
    const cursor =
      typeof input?.cursor === "string" && input.cursor.trim()
        ? input.cursor
        : null
    return { scope, stage, q, bizCode, cursor }
  },
})
