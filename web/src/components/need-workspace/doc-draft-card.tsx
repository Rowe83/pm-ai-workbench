"use client"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { MarkdownView } from "@/components/common/markdown-view"
import { gapLabel } from "@/lib/needs/doc-gaps"
import type { DocGap } from "@/lib/needs"

export type DocDraftStatus = "streaming" | "done" | "error"

type DocDraftCardProps = {
  content: string
  gaps: DocGap[]
  status: DocDraftStatus
  draftVersion?: number
  protoVersion?: number
  structureWarnings?: string[]
  errorMessage?: string | null
  onRetry?: () => void
  renderMode?: "preview" | "plain"
}

const STATUS_TEXT: Record<DocDraftStatus, string> = {
  streaming: "生成中…",
  done: "已生成",
  error: "生成失败",
}

export const DocDraftCard = ({
  content,
  gaps,
  status,
  draftVersion,
  protoVersion,
  structureWarnings = [],
  errorMessage,
  onRetry,
  renderMode = "preview",
}: DocDraftCardProps) => {
  const isStreaming = status === "streaming"

  const handleRetryClick = () => {
    onRetry?.()
  }

  return (
    <Card
      role="region"
      aria-label="文档草稿"
      aria-busy={isStreaming}
      className="shadow-none"
    >
      <CardHeader className="flex-row items-center justify-between space-y-0 px-3.5 py-2.5">
        <CardTitle className="text-[12.5px]">
          文档草稿
          {draftVersion ? (
            <Badge variant="outline" className="ml-2 text-[10.5px] font-normal">
              v{draftVersion}
            </Badge>
          ) : null}
          {protoVersion ? (
            <span className="ml-1.5 font-normal text-muted-foreground">
              原型 v{protoVersion}
            </span>
          ) : null}
        </CardTitle>
        <Badge
          variant={status === "error" ? "destructive" : "secondary"}
          className="text-[10.5px]"
        >
          {STATUS_TEXT[status]}
        </Badge>
      </CardHeader>
      <CardContent className="space-y-3 px-3.5 pb-3 pt-0">
        <div
          role="log"
          aria-live="polite"
          aria-label="文档草稿正文"
          className="min-h-[2rem]"
        >
          {renderMode === "preview" ? (
            <MarkdownView content={content} streaming={isStreaming} />
          ) : (
            <div className="whitespace-pre-wrap break-words text-[12.8px] leading-relaxed text-foreground">
              {content || (isStreaming ? "正在生成文档…" : "（无正文）")}
            </div>
          )}
          {isStreaming ? (
            <span
              aria-hidden="true"
              className="ml-0.5 inline-block h-3.5 w-1 animate-pulse bg-foreground align-middle"
            />
          ) : null}
        </div>

        {structureWarnings.length > 0 ? (
          <section
            aria-label="章节结构提示"
            className="rounded-md border border-amber-200 bg-amber-50 px-2.5 py-2 text-[12px] text-amber-900"
          >
            <p className="font-medium">结构提示</p>
            <ul className="mt-1 list-disc pl-4">
              {structureWarnings.map((warning) => (
                <li key={warning}>{warning}</li>
              ))}
            </ul>
          </section>
        ) : null}

        {status === "error" ? (
          <div
            role="alert"
            className="flex items-center justify-between gap-2 rounded-md bg-destructive/5 px-2.5 py-2 text-[12px] text-destructive"
          >
            <span>{errorMessage ?? "文档生成失败，请稍后重试"}</span>
            {onRetry ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 px-2 text-[11.5px]"
                aria-label="重新生成文档"
                onClick={handleRetryClick}
              >
                重试
              </Button>
            ) : null}
          </div>
        ) : null}

        {gaps.length > 0 ? (
          <section aria-label="文档缺口" className="space-y-1.5">
            <h3 className="text-[11.5px] font-medium text-muted-foreground">
              缺口 · {gaps.length}
            </h3>
            <ul className="space-y-1.5">
              {gaps.map((gap, index) => (
                <li
                  key={`${gap.code}-${index}`}
                  className="flex items-start gap-2 text-[12px]"
                >
                  <Badge
                    variant="outline"
                    className="shrink-0 border-amber-300 bg-amber-50 text-[10.5px] text-amber-800"
                  >
                    {gapLabel(gap.code)}
                  </Badge>
                  <span className="min-w-0 text-muted-foreground">
                    {gap.message}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </CardContent>
    </Card>
  )
}