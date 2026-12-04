"use client"

import Link from "next/link"
import { Button } from "@/components/ui/button"
import { EmptyState } from "@/components/shell/empty-state"
import { appToast } from "@/components/shell/app-toast"
import { ApiError } from "@/lib/api"
import {
  highlightHitSnippet,
  recalcItemRefs,
  typeTitle,
  type LibraryViewItem,
} from "@/lib/library"
import { cn } from "@/lib/utils"

type LibraryItemListProps = {
  items: LibraryViewItem[]
  group: string
  emptyName?: string
  loading?: boolean
  highlightQuery?: string
  highlightItemId?: string | null
  onConnect: () => void
  onUpload?: () => void
  onClearFilters?: () => void
  onRecalced: () => void
  onViewCitations: (item: LibraryViewItem) => void
}

export const LibraryItemList = ({
  items,
  group,
  emptyName,
  loading,
  highlightQuery = "",
  highlightItemId = null,
  onConnect,
  onUpload,
  onClearFilters,
  onRecalced,
  onViewCitations,
}: LibraryItemListProps) => {
  if (loading) {
    return (
      <div className="px-6 py-12 text-center text-[12.5px] text-muted-foreground">
        加载中…
      </div>
    )
  }

  if (!items.length) {
    if (emptyName) {
      return (
        <EmptyState
          title={`「${emptyName}」还没有资料`}
          description="把这个业务线的飞书空间挂进来，或直接上传文件；归档的需求会自动落到这里。"
          actionLabel="接入飞书空间"
          onAction={onConnect}
        />
      )
    }
    if (onClearFilters) {
      return (
        <EmptyState
          title="未找到相关内容"
          description="试试更短的关键词，或清空筛选条件后重新浏览。"
          actionLabel="清空筛选"
          onAction={onClearFilters}
        />
      )
    }
    return (
      <EmptyState
        title="还没有条目"
        description="上传文件或接入飞书空间后，资料会在这里被检索与引用。"
        actionLabel={onUpload ? "上传资料" : undefined}
        onAction={onUpload}
      />
    )
  }

  return (
    <ul className="divide-y divide-border">
      {items.map((item) =>
        item.kind === "need" ? (
          <NeedCard
            key={item.id}
            item={item}
            showBiz={group === "all"}
            highlighted={highlightItemId === item.id}
          />
        ) : (
          <DocCard
            key={item.id}
            item={item}
            showBiz={group === "all"}
            highlighted={highlightItemId === item.id}
            highlightQuery={highlightQuery}
            onRecalced={onRecalced}
            onViewCitations={onViewCitations}
          />
        )
      )}
    </ul>
  )
}

const openSource = (item: LibraryViewItem) => {
  const uri = item.sourceUri
  if (!uri) {
    appToast.info("跳原文", `${item.src} · 暂无原文链接`)
    return
  }
  if (uri.startsWith("http://") || uri.startsWith("https://")) {
    window.open(uri, "_blank", "noopener,noreferrer")
    return
  }
  if (uri.startsWith("/")) {
    window.location.href = uri
    return
  }
  appToast.info("跳原文", uri)
}

const cardClassName = (highlighted: boolean) =>
  cn("px-4 py-3.5", highlighted && "ring-2 ring-primary/60 bg-primary/5")

const NeedCard = ({
  item,
  showBiz,
  highlighted,
}: {
  item: LibraryViewItem
  showBiz: boolean
  highlighted: boolean
}) => {
  const needId = item.needId || item.id.replace(/^need:/, "")
  return (
    <li data-library-item-id={item.id} className={cardClassName(highlighted)}>
      <div className="flex flex-wrap items-center gap-2 text-[12.8px]">
        <Link
          href={`/make/${needId}`}
          className="font-medium hover:underline"
        >
          {item.title}
        </Link>
        <span className="rounded bg-secondary px-1.5 text-[10.5px]">历史需求</span>
        {showBiz && item.bizName ? (
          <span className="rounded bg-muted px-1.5 text-[10.5px] text-muted-foreground">
            {item.bizName}
          </span>
        ) : null}
        <span className="text-[11.5px] text-muted-foreground">
          {item.time} 交付
        </span>
      </div>
      <p className="mt-1.5 text-[12.2px] text-muted-foreground">{item.snip}</p>
      <div className="mt-2 flex flex-wrap items-center gap-3 text-[11.5px] text-muted-foreground">
        <span>
          被引用 <b className="text-foreground">{item.refs}</b> 次
        </span>
        <Link href={`/make/${needId}`} className="underline">
          打开需求
        </Link>
        <Link
          href={`/make/${needId}?tab=decision`}
          className="underline"
        >
          看当时结论
        </Link>
        <span className="ml-auto">可被新需求引用</span>
      </div>
    </li>
  )
}

const DocCard = ({
  item,
  showBiz,
  highlighted,
  highlightQuery,
  onRecalced,
  onViewCitations,
}: {
  item: LibraryViewItem
  showBiz: boolean
  highlighted: boolean
  highlightQuery: string
  onRecalced: () => void
  onViewCitations: (item: LibraryViewItem) => void
}) => {
  const hitSegments = item.hitSnippet
    ? highlightHitSnippet(item.hitSnippet, highlightQuery)
    : []

  const handleRecalc = async () => {
    try {
      const result = await recalcItemRefs(item.id)
      appToast.info(
        "已重算",
        `引用 ${result.ref_count} · ${result.stale ? "仍可能失效" : "已刷新"}`
      )
      onRecalced()
    } catch (error) {
      const detail = error instanceof ApiError ? error.detail : "请稍后重试"
      appToast.info("重算失败", detail)
    }
  }

  return (
    <li data-library-item-id={item.id} className={cardClassName(highlighted)}>
      <div className="flex flex-wrap items-center gap-2 text-[12.8px]">
        <button
          type="button"
          className="font-medium hover:underline"
          onClick={() => openSource(item)}
        >
          {item.title}
        </button>
        <span
          className={cn(
            "rounded px-1.5 text-[10.5px]",
            item.type === "clause" && "bg-sky-500/10 text-sky-700",
            item.type === "metric" && "bg-emerald-500/10 text-emerald-700",
            item.type === "user" && "bg-amber-500/10 text-amber-800",
            item.type === "comp" && "bg-violet-500/10 text-violet-700",
            item.type === "decision" && "bg-secondary text-foreground"
          )}
        >
          {typeTitle(item.type)}
        </span>
        {showBiz && item.bizName ? (
          <span className="rounded bg-muted px-1.5 text-[10.5px] text-muted-foreground">
            {item.bizName}
          </span>
        ) : null}
        {item.level === "L3" ? (
          <span className="rounded bg-destructive/10 px-1.5 text-[10.5px] text-destructive">
            L3
          </span>
        ) : null}
        <span className="text-[11.5px] text-muted-foreground">
          {item.src} · {item.time}
        </span>
      </div>
      <p className="mt-1.5 text-[12.2px] text-muted-foreground">{item.snip}</p>
      {item.keywords && item.keywords.length > 0 ? (
        <div
          className="mt-1.5 flex flex-wrap gap-1"
          aria-label="关键词"
        >
          {item.keywords.map((keyword) => (
            <span
              key={keyword}
              className="rounded bg-muted px-1.5 text-[10.5px] text-muted-foreground"
            >
              {keyword}
            </span>
          ))}
        </div>
      ) : null}
      {item.hitSnippet ? (
        <p className="mt-1 text-[11.5px] text-muted-foreground">
          命中：
          {hitSegments.map((segment, index) =>
            segment.hit ? (
              <mark
                key={`${index}-${segment.text}`}
                className="rounded-sm bg-amber-500/20 px-0.5 font-medium text-foreground"
              >
                {segment.text}
              </mark>
            ) : (
              <span key={`${index}-${segment.text}`}>{segment.text}</span>
            )
          )}
        </p>
      ) : null}
      {item.stale ? (
        <div className="mt-2 flex flex-wrap items-center gap-2 rounded-md bg-warning/10 px-2.5 py-2 text-[12px] text-warning">
          <span className="flex-1">⚠ {item.staleNote || "源可能已更新"}</span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-7"
            onClick={handleRecalc}
          >
            重算
          </Button>
        </div>
      ) : null}
      <div className="mt-2 flex flex-wrap items-center gap-3 text-[11.5px] text-muted-foreground">
        <span>
          被引用 <b className="text-foreground">{item.refs}</b> 次
        </span>
        <button
          type="button"
          className="underline"
          onClick={() => openSource(item)}
        >
          跳原文
        </button>
        <button
          type="button"
          className="underline"
          onClick={() => onViewCitations(item)}
        >
          查看引用
        </button>
        <span className="ml-auto">
          {item.level === "L3" ? "仅可用于私有模型" : ""}
        </span>
      </div>
    </li>
  )
}
