"use client"

import { useEffect, useMemo, useReducer, useRef, useState } from "react"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { CitationsSheet } from "@/components/library/citations-sheet"
import { DesignSystemPanel } from "@/components/library/design-system-panel"
import { LibraryItemList } from "@/components/library/library-item-list"
import { LibraryNav } from "@/components/library/library-nav"
import { UploadSheet } from "@/components/library/upload-sheet"
import { appToast } from "@/components/shell/app-toast"
import { ShellPage } from "@/components/shell/shell-page"
import { ApiError } from "@/lib/api"
import {
  LIBRARY_TYPES,
  countByType,
  fetchBizLines,
  fetchConnectorStatus,
  fetchLibraryItems,
  fetchLibraryNav,
  filterByTypeAndQuery,
  initialSearchQueryState,
  mapLibraryItem,
  mapRetrieveHit,
  retrieveLibrary,
  searchQueryReducer,
  shouldUseRetrieve,
  type BizLine,
  type ConnectorStatus,
  type LibraryNav as LibraryNavData,
  type LibraryViewItem,
} from "@/lib/library"
import { cn } from "@/lib/utils"

const RETRIEVE_CAP = 20

type LibraryViewProps = {
  initialItemId?: string | null
}

export const LibraryView = ({ initialItemId = null }: LibraryViewProps) => {
  const scrolledItemIdRef = useRef<string | null>(null)
  const [group, setGroup] = useState("all")
  const [type, setType] = useState("")
  const [search, dispatchSearch] = useReducer(
    searchQueryReducer,
    initialSearchQueryState
  )
  const [nav, setNav] = useState<LibraryNavData | null>(null)
  const [bizLines, setBizLines] = useState<BizLine[]>([])
  const [connector, setConnector] = useState<ConnectorStatus | null>(null)
  const [rawItems, setRawItems] = useState<LibraryViewItem[]>([])
  const [loadingItems, setLoadingItems] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [retrieveDegraded, setRetrieveDegraded] = useState<string | null>(null)
  const [uploadOpen, setUploadOpen] = useState(false)
  const [citationItem, setCitationItem] = useState<LibraryViewItem | null>(null)
  const [refreshKey, setRefreshKey] = useState(0)

  const isDesign = group === "design"
  const isNeed = group === "need"
  const isGeneral = group === "general"
  const biz = nav?.biz.find((item) => item.code === group)
  const headName = isDesign
    ? "设计系统"
    : isGeneral
      ? "公共通用"
      : isNeed
        ? "历史需求"
        : biz
          ? biz.name
          : "知识库"
  const trimmedQuery = search.committed
  const useRetrieve = shouldUseRetrieve(search.committed, {
    isDesign,
    isNeed,
    isGeneral,
  })

  const handleSubmitSearch = () => {
    dispatchSearch({ type: "submit" })
  }

  useEffect(() => {
    let cancelled = false
    Promise.all([
      fetchLibraryNav(),
      fetchConnectorStatus(),
      fetchBizLines(),
    ])
      .then(([navData, connectorData, lines]) => {
        if (cancelled) return
        setNav(navData)
        setConnector(connectorData)
        setBizLines(lines)
      })
      .catch((error: unknown) => {
        if (cancelled) return
        const detail =
          error instanceof ApiError ? error.detail : "无法加载知识库导航"
        setLoadError(detail)
        appToast.info("知识库 API", detail)
      })
    return () => {
      cancelled = true
    }
  }, [refreshKey])

  useEffect(() => {
    if (isDesign) {
      setRawItems([])
      setLoadingItems(false)
      return
    }

    let cancelled = false
    setLoadingItems(true)

    if (useRetrieve && bizLines.length === 0) {
      return () => {
        cancelled = true
      }
    }

    const loadBrowse = (kb: string, q?: string) =>
      fetchLibraryItems({
        kb,
        page_size: 100,
        ...(q ? { q } : {}),
      }).then((data) => data.items.map(mapLibraryItem))

    const loadRetrieveForBiz = async (bizLineId: string) => {
      const response = await retrieveLibrary({
        query: trimmedQuery,
        biz_line_id: bizLineId,
        top_k: RETRIEVE_CAP,
      })
      return {
        hits: response.hits.map((hit) => mapRetrieveHit(hit, bizLines)),
        degraded: response.degraded ?? null,
      }
    }

    const run = async () => {
      try {
        if (isNeed) {
          const rows = await loadBrowse("need", trimmedQuery || undefined)
          if (cancelled) return
          setRawItems(rows)
          setRetrieveDegraded(null)
          setLoadError(null)
          return
        }

        if (!useRetrieve) {
          const rows = await loadBrowse(group)
          if (cancelled) return
          setRawItems(rows)
          setRetrieveDegraded(null)
          setLoadError(null)
          return
        }

        let rows: LibraryViewItem[] = []
        let degraded: string | null = null
        if (group === "all") {
          const seen = new Set<string>()
          for (const line of bizLines) {
            const result = await loadRetrieveForBiz(line.id)
            if (result.degraded) degraded = result.degraded
            for (const hit of result.hits) {
              if (seen.has(hit.id)) continue
              seen.add(hit.id)
              rows.push(hit)
              if (rows.length >= RETRIEVE_CAP) break
            }
            if (rows.length >= RETRIEVE_CAP) break
          }
        } else {
          const bizId = bizLines.find((item) => item.code === group)?.id
          if (!bizId) {
            throw new ApiError(400, "BIZ_NOT_FOUND")
          }
          const result = await loadRetrieveForBiz(bizId)
          rows = result.hits
          degraded = result.degraded
        }

        if (cancelled) return
        setRawItems(rows)
        setRetrieveDegraded(degraded)
        setLoadError(null)
      } catch (error: unknown) {
        if (cancelled) return
        const detail =
          error instanceof ApiError ? error.detail : "检索失败，已回退关键词列表"
        appToast.info("混合检索", detail)
        try {
          const fallback = await loadBrowse(group, trimmedQuery || undefined)
          if (cancelled) return
          setRawItems(fallback)
          setRetrieveDegraded("embed")
          setLoadError(null)
        } catch (fallbackError: unknown) {
          if (cancelled) return
          setRawItems([])
          setRetrieveDegraded(null)
          setLoadError(
            fallbackError instanceof ApiError
              ? fallbackError.detail
              : "无法加载知识库条目"
          )
        }
      } finally {
        if (!cancelled) setLoadingItems(false)
      }
    }

    void run()
    return () => {
      cancelled = true
    }
  }, [
    group,
    isDesign,
    isNeed,
    useRetrieve,
    trimmedQuery,
    bizLines,
    refreshKey,
  ])

  const items = useMemo(
    () =>
      filterByTypeAndQuery(
        rawItems,
        type,
        // Text filter only after explicit submit — never while typing (draft).
        useRetrieve ? "" : search.committed
      ),
    [rawItems, type, search.committed, useRetrieve]
  )

  useEffect(() => {
    if (!initialItemId || loadingItems) return
    if (scrolledItemIdRef.current === initialItemId) return
    const card = Array.from(
      document.querySelectorAll<HTMLElement>("[data-library-item-id]")
    ).find((element) => element.dataset.libraryItemId === initialItemId)
    if (!card) return
    scrolledItemIdRef.current = initialItemId
    card.scrollIntoView({ behavior: "smooth", block: "center" })
  }, [initialItemId, loadingItems, items])

  const subtitle = useMemo(() => {
    if (group === "all") {
      return `${nav?.biz.length ?? 0} 个业务线库 · ${nav?.all_count ?? 0} 条 · ${
        connector
          ? `飞书${connector.ok ? "轮询" : "降级"} ${connector.interval}`
          : "飞书状态…"
      } · 归档需求自动归入对应业务线`
    }
    if (isDesign) {
      return "跨业务线共用的组件、色彩与间距 · 原型和文档都从这里取，改一处全同步"
    }
    if (isNeed) {
      const needCount =
        nav?.common.find((item) => item.code === "need")?.count ?? rawItems.length
      return `全部已归档需求 ${needCount} 条 · 按交付时间排 · 可被新需求直接引用`
    }
    return "业务线知识库 · 检索按库鉴权 · 归档需求自动归入本库"
  }, [group, isDesign, isNeed, nav, connector, rawItems.length])

  const handleConnect = () => {
    appToast.info(
      "接入飞书",
      connector?.detail || "P0 为连接器 stub；真连接属 P0.5"
    )
  }

  const handleRefresh = () => setRefreshKey((value) => value + 1)

  const handleClearFilters = () => {
    setType("")
    dispatchSearch({ type: "reset" })
  }

  const hasActiveFilters = Boolean(search.committed || type)

  const defaultBizCode =
    biz?.code ||
    (group !== "all" && group !== "need" && group !== "design" ? group : undefined)

  return (
    <ShellPage>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="text-[12px] text-muted-foreground">
            <Link href="/today" className="hover:underline">
              首页
            </Link>{" "}
            / 知识库
            {group !== "all" ? ` / ${headName}` : ""}
          </div>
          <h1 className="mt-1 text-[22px] font-semibold tracking-tight">
            {group === "all" ? "知识库" : headName}
          </h1>
          <p className="mt-1 max-w-[720px] text-[12.8px] text-muted-foreground">
            {subtitle}
          </p>
          {loadError ? (
            <p className="mt-1 text-[12px] text-destructive">{loadError}</p>
          ) : null}
        </div>
        <div className="flex gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setUploadOpen(true)}
          >
            上传文件
          </Button>
          <Button type="button" size="sm" onClick={handleConnect}>
            ＋ 接入
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[220px_minmax(0,1fr)]">
        <LibraryNav
          group={group}
          nav={nav}
          connector={connector}
          onGroupChange={(next) => {
            setGroup(next)
            setType("")
            dispatchSearch({ type: "reset" })
          }}
          onCreateKb={() =>
            appToast.info("新建知识库", "P0 走配置/管理员；自助向导属后续")
          }
        />

        <section className="overflow-hidden rounded-xl border border-border bg-background">
          {isDesign ? (
            <DesignSystemPanel />
          ) : (
            <>
              {biz ? (
                <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-2.5 text-[12px]">
                  <span className="rounded bg-secondary px-1.5 text-[10.5px] font-medium">
                    {biz.name}
                  </span>
                  <span className="text-muted-foreground">
                    业务线知识库 · {biz.count} 条
                  </span>
                </div>
              ) : null}

              <div className="flex gap-2 border-b border-border px-4 py-3">
                <Input
                  value={search.draft}
                  onChange={(event) =>
                    dispatchSearch({
                      type: "setDraft",
                      value: event.target.value,
                    })
                  }
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault()
                      handleSubmitSearch()
                    }
                  }}
                  placeholder={
                    group === "all"
                      ? "搜全部业务线，输入后回车搜索…"
                      : `在「${headName}」里搜，输入后回车搜索…`
                  }
                  aria-label="搜索知识库"
                  className="flex-1"
                />
                <Button
                  type="button"
                  variant="secondary"
                  onClick={handleSubmitSearch}
                  aria-label="执行搜索"
                >
                  搜索
                </Button>
              </div>

              {retrieveDegraded === "embed" ||
              retrieveDegraded === "rerank" ? (
                <div
                  className="border-b border-border bg-amber-500/10 px-4 py-2 text-[11.5px] text-amber-800"
                  role="status"
                >
                  当前为关键词检索（语义检索未启用）
                </div>
              ) : null}

              <div className="flex flex-wrap gap-1.5 border-b border-border px-4 py-2.5">
                <TypeChip
                  label="全部类型"
                  active={type === ""}
                  onClick={() => setType("")}
                />
                {LIBRARY_TYPES.map((item) => {
                  const count = countByType(rawItems, item.key)
                  return (
                    <TypeChip
                      key={item.key}
                      label={item.title}
                      count={count}
                      active={type === item.key}
                      disabled={count === 0}
                      onClick={() => setType(item.key)}
                    />
                  )
                })}
              </div>

              <LibraryItemList
                items={items}
                group={group}
                loading={loadingItems}
                highlightQuery={trimmedQuery}
                highlightItemId={initialItemId ?? null}
                emptyName={
                  !search.committed && !type && group !== "all"
                    ? headName
                    : undefined
                }
                onConnect={handleConnect}
                onUpload={() => setUploadOpen(true)}
                onClearFilters={hasActiveFilters ? handleClearFilters : undefined}
                onRecalced={handleRefresh}
                onViewCitations={setCitationItem}
              />
            </>
          )}
        </section>
      </div>

      <UploadSheet
        open={uploadOpen}
        onOpenChange={setUploadOpen}
        bizLines={nav?.biz ?? []}
        defaultBizCode={defaultBizCode}
        onCreated={handleRefresh}
      />

      <CitationsSheet
        open={citationItem !== null}
        onOpenChange={(open) => {
          if (!open) setCitationItem(null)
        }}
        itemId={citationItem?.kind === "item" ? citationItem.id : null}
        itemTitle={citationItem?.title}
      />
    </ShellPage>
  )
}

const TypeChip = ({
  label,
  count,
  active,
  disabled,
  onClick,
}: {
  label: string
  count?: number
  active: boolean
  disabled?: boolean
  onClick: () => void
}) => (
  <button
    type="button"
    disabled={disabled}
    className={cn(
      "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11.5px]",
      active
        ? "bg-foreground text-background"
        : "bg-muted text-muted-foreground hover:text-foreground",
      disabled && "cursor-not-allowed opacity-40"
    )}
    onClick={onClick}
  >
    {label}
    {count !== undefined ? <i className="not-italic opacity-70">{count}</i> : null}
  </button>
)
