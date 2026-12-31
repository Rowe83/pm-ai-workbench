"use client"

import { MarkdownView } from "@/components/common/markdown-view"
import { Button } from "@/components/ui/button"
import type { ArtifactDetail, ArtifactRef } from "@/lib/studio/generated"
import { cn } from "@/lib/utils"
import {
  previewBlockReason,
  refLabel,
  type SaveErrorView,
} from "@/components/studio/artifacts/artifact-logic"

const PREVIEW_BLOCK_COPY: Record<string, string> = {
  preview_unavailable: "当前版本未提供可执行预览，已保留只读元数据。",
  preview_url_unsafe: "预览地址未通过隔离校验，已拒绝加载。",
  detail_missing: "成果详情尚未加载。",
  not_prototype: "",
}

export const ArtifactContentView = ({
  selectedRef,
  detail,
  detailLoading,
  detailError,
  previewUrl,
  safeRefs,
  staleReasons,
  historical,
  onRetry,
}: {
  selectedRef: ArtifactRef | null
  detail: ArtifactDetail | null
  detailLoading?: boolean
  detailError?: SaveErrorView | null
  previewUrl?: string | null
  safeRefs: ArtifactRef[]
  staleReasons: string[]
  historical: ArtifactRef | null
  onRetry?: () => void
}) => {
  if (selectedRef === null) {
    return (
      <div className="flex h-full min-h-[200px] items-center justify-center text-sm text-muted-foreground">
        选择作品查看
      </div>
    )
  }
  if (detailLoading && !detail) {
    return (
      <div className="flex h-full min-h-[200px] items-center justify-center text-sm text-muted-foreground">
        加载中…
      </div>
    )
  }
  if (detailError && !detail) {
    return (
      <div
        role="alert"
        className="flex flex-col items-center gap-3 rounded-[12px] border border-destructive/30 bg-white p-6 text-sm"
      >
        <p>{detailError.message}</p>
        {onRetry ? (
          <Button type="button" size="sm" variant="outline" onClick={onRetry}>
            重试
          </Button>
        ) : null}
      </div>
    )
  }
  if (!detail) {
    return (
      <div className="flex h-full min-h-[200px] items-center justify-center text-sm text-muted-foreground">
        暂无成果内容
      </div>
    )
  }

  const blockReason =
    selectedRef.kind === "prototype"
      ? previewBlockReason(selectedRef, detail, previewUrl)
      : null
  const sourceProto =
    detail.sourceProtoId != null
      ? safeRefs.find((ref) => ref.artifactId === detail.sourceProtoId) ?? null
      : null

  return (
    <div className="flex min-h-full flex-col">
      {historical ? (
        <div
          data-testid="historical-artifact-notice"
          className="mb-3 rounded-[9px] bg-accent px-3 py-2 text-[13px] text-accent-foreground"
        >
          正在查看历史版本 V{selectedRef.version}，最新版本 V
          {historical.version}；查看不会更改当前版本。
        </div>
      ) : null}
      {staleReasons.length > 0 ? (
        <div
          data-testid="artifact-stale-reasons"
          className="mb-3 rounded-[9px] border border-warning/30 bg-warning/10 px-3 py-2 text-[13px]"
        >
          不同步原因：{staleReasons.join("、")}
        </div>
      ) : null}

      {selectedRef.kind === "prototype" ? (
        blockReason === null ? (
          <iframe
            data-testid="studio-preview-frame"
            title={`${refLabel(selectedRef)} 隔离预览`}
            src={previewUrl ?? undefined}
            sandbox="allow-scripts"
            referrerPolicy="no-referrer"
            className="min-h-[420px] w-full flex-1 rounded-[11px] border border-border bg-white shadow-sm"
          />
        ) : (
          <div className="flex min-h-[300px] flex-1 flex-col items-center justify-center rounded-[11px] border border-border bg-white p-6 text-center text-sm">
            <p className="font-medium">预览不可用</p>
            <p className="mt-1 max-w-[360px] text-muted-foreground">
              {PREVIEW_BLOCK_COPY[blockReason] ?? "当前无法显示隔离预览。"}
            </p>
          </div>
        )
      ) : (
        <div className="flex min-h-0 flex-1 flex-col">
          <article
            data-testid="document-view"
            className="min-h-[300px] flex-1 rounded-[11px] border border-border bg-white px-6 py-6 shadow-sm md:px-9 md:py-9"
          >
            <MarkdownView content={detail.markdown ?? ""} />
          </article>
          <div
            data-testid="document-source"
            className="mt-3 text-[12.5px] text-muted-foreground"
          >
            {detail.sourceProtoId == null
              ? "独立文档（无原型依据）"
              : sourceProto
                ? `来源：${refLabel(sourceProto)}`
                : "来源原型已不可用"}
          </div>
          {(detail.gaps ?? []).length > 0 ? (
            <ul
              data-testid="document-gaps"
              className="mt-3 space-y-1.5 rounded-[11px] border border-border bg-white p-3 text-[13px]"
            >
              {(detail.gaps ?? []).map((gap) => (
                <li key={gap.code} className="flex items-start gap-2">
                  <span
                    className={cn(
                      "mt-0.5 rounded px-1.5 py-0.5 text-[11px] font-medium",
                      gap.blocking
                        ? "bg-destructive/10 text-destructive"
                        : "bg-warning/10 text-warning"
                    )}
                  >
                    {gap.blocking ? "阻断" : "待确认"}
                  </span>
                  <span>{gap.message}</span>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      )}
    </div>
  )
}
