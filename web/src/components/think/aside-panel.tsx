"use client"

import type { KeyboardEvent } from "react"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { useAsideRetrieve } from "@/components/think/use-aside-retrieve"
import type { BizLine } from "@/lib/library"
import { toggleChunkId } from "@/lib/think"
import { cn } from "@/lib/utils"

type AsidePanelProps = {
  threadId: string
  needId: string | null
  bizLineId: string | null
  bizLineName: string | null
  bizLines: BizLine[]
  selectedBizCode: string | null
  onSelectBizCode: (code: string) => void
  selectedChunkIds: string[]
  onSelectedChunkIdsChange: (ids: string[]) => void
  retrieveQuery: string
  onRetrieveQueryCommit: (query: string) => void
}

const EmptyRow = ({ badge, text }: { badge: string; text: string }) => (
  <div className="flex items-start gap-2 rounded-md px-1 py-1.5">
    <span className="rounded bg-muted px-1.5 text-[10.5px] text-muted-foreground">
      {badge}
    </span>
    <span className="text-[12.2px] leading-snug text-muted-foreground">
      {text}
    </span>
  </div>
)

export const AsidePanel = ({
  threadId,
  needId,
  bizLineId,
  bizLineName,
  bizLines,
  selectedBizCode,
  onSelectBizCode,
  selectedChunkIds,
  onSelectedChunkIdsChange,
  onRetrieveQueryCommit,
}: AsidePanelProps) => {
  const {
    draftQuery,
    setDraftQuery,
    hits,
    degraded,
    loading,
    canRetrieve,
    handleRetrieve,
  } = useAsideRetrieve({
    threadId,
    needId,
    bizLineId,
    onSelectedChunkIdsChange,
    onRetrieveQueryCommit,
  })

  const selectableHits = hits.filter(
    (hit): hit is typeof hit & { chunk_id: string } =>
      typeof hit.chunk_id === "string" && hit.chunk_id.length > 0
  )
  const selectedCount = selectedChunkIds.length
  const totalCount = selectableHits.length

  const handleToggle = (chunkId: string) => {
    onSelectedChunkIdsChange(toggleChunkId(selectedChunkIds, chunkId))
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== "Enter") return
    event.preventDefault()
    void handleRetrieve()
  }

  return (
    <aside
      className="flex h-full min-h-0 flex-col gap-3 overflow-y-auto overscroll-contain"
      aria-label="会话参考"
    >
      <div className="rounded-[10px] border border-border bg-background shadow-sm">
        <div className="flex items-center justify-between border-b border-border px-3.5 py-2.5">
          <div className="text-[12.5px] font-semibold text-foreground">
            结论
            <span className="ml-1.5 font-normal text-muted-foreground">
              {needId ? "已挂需求" : "还没有"}
            </span>
          </div>
          {needId ? (
            <Link
              href={`/make/${needId}?tab=decision`}
              className="text-[12px] text-muted-foreground hover:text-foreground"
            >
              打开
            </Link>
          ) : null}
        </div>
        <div className="px-3.5 py-3 text-[12px] leading-relaxed text-muted-foreground">
          {needId ? (
            <p>
              本对话已挂到需求。点「打开」查看结论初稿（由挑点生成）；后续
              delta 卡另开。
            </p>
          ) : (
            <p>
              聊到有结论时，先「＋收进」挑点，再点「生成需求」挂到需求工作区。
            </p>
          )}
        </div>
      </div>

      <div className="rounded-[10px] border border-border bg-background shadow-sm">
        <div className="border-b border-border px-3.5 py-2.5 text-[12.5px] font-semibold text-foreground">
          素材
        </div>
        <div className="space-y-3 px-3.5 py-3">
          <div>
            <div className="mb-1.5 text-[11px] font-semibold tracking-wide text-muted-foreground">
              引用来源
            </div>

            {!canRetrieve ? (
              <EmptyRow badge="—" text="无可用业务线，无法检索。" />
            ) : (
              <div className="space-y-2">
                {needId ? (
                  <div className="text-[11px] text-muted-foreground">
                    已挂需求
                    {bizLineName ? ` · ${bizLineName}` : ""}
                  </div>
                ) : (
                  <select
                    className="flex h-8 w-full rounded-md border border-input bg-transparent px-2 text-[12px]"
                    value={selectedBizCode ?? ""}
                    onChange={(event) => onSelectBizCode(event.target.value)}
                    aria-label="检索业务线"
                    disabled={loading || bizLines.length === 0}
                  >
                    {bizLines.map((line) => (
                      <option key={line.id} value={line.code}>
                        {line.name}
                      </option>
                    ))}
                  </select>
                )}
                <div className="flex gap-1.5">
                  <Input
                    value={draftQuery}
                    onChange={(event) => setDraftQuery(event.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder="关键词检索…"
                    aria-label="知识库检索关键词"
                    disabled={loading}
                    className="h-8 text-[12px]"
                  />
                  <Button
                    type="button"
                    size="sm"
                    className="h-8 shrink-0 px-2.5 text-[12px]"
                    disabled={loading}
                    onClick={() => void handleRetrieve()}
                    aria-label="检索知识库"
                  >
                    {loading ? "…" : "检索"}
                  </Button>
                </div>

                {degraded === "embed" || degraded === "rerank" ? (
                  <p
                    className="rounded-md bg-amber-500/10 px-2 py-1 text-[11px] text-amber-800"
                    role="status"
                  >
                    当前为关键词检索（语义检索未启用）
                  </p>
                ) : null}

                {selectableHits.length === 0 ? (
                  <p className="text-[12px] leading-snug text-muted-foreground">
                    输入关键词检索知识库。勾选命中后，下一条消息会把引用注入对话。
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    <div className="text-[11px] text-muted-foreground">
                      已选 {selectedCount} / {totalCount} · 发送时注入
                    </div>
                    <ul className="space-y-1.5" aria-label="检索命中">
                      {selectableHits.map((hit) => {
                        const checked = selectedChunkIds.includes(hit.chunk_id)
                        return (
                          <li key={hit.chunk_id}>
                            <label
                              className={cn(
                                "flex cursor-pointer items-start gap-2 rounded-md border border-border px-2 py-1.5",
                                checked ? "bg-background" : "opacity-60"
                              )}
                            >
                              <input
                                type="checkbox"
                                className="mt-0.5"
                                checked={checked}
                                onChange={() => handleToggle(hit.chunk_id)}
                                aria-label={`选择 ${hit.title}`}
                              />
                              <span className="min-w-0 flex-1">
                                <span className="flex flex-wrap items-center gap-1.5">
                                  <span className="text-[12px] font-semibold text-foreground">
                                    {hit.title}
                                  </span>
                                  <span className="rounded bg-muted px-1 text-[10px] text-muted-foreground">
                                    {hit.level}
                                  </span>
                                </span>
                                {hit.snippet ? (
                                  <span className="mt-0.5 block line-clamp-2 text-[11px] leading-snug text-muted-foreground">
                                    {hit.snippet}
                                  </span>
                                ) : null}
                                {(hit.keywords ?? []).length > 0 ? (
                                  <span className="mt-1 flex flex-wrap gap-1">
                                    {(hit.keywords ?? []).slice(0, 4).map((keyword) => (
                                      <span
                                        key={keyword}
                                        className="rounded bg-muted px-1 text-[10px] text-muted-foreground"
                                      >
                                        {keyword}
                                      </span>
                                    ))}
                                  </span>
                                ) : null}
                              </span>
                            </label>
                          </li>
                        )
                      })}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>
          <div>
            <div className="mb-1.5 text-[11px] font-semibold tracking-wide text-muted-foreground">
              分支
            </div>
            <EmptyRow badge="归档" text="还没有分支方案" />
          </div>
        </div>
      </div>
    </aside>
  )
}
