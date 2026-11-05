"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { DesignSystemPanel } from "@/components/library/design-system-panel"
import { LibraryItemList } from "@/components/library/library-item-list"
import { LibraryNav } from "@/components/library/library-nav"
import { appToast } from "@/components/shell/app-toast"
import {
  filterLibraryItems,
  libraryTypeCount,
  mockDb,
} from "@/lib/mock"
import { cn } from "@/lib/utils"

export const LibraryView = () => {
  const [group, setGroup] = useState("all")
  const [type, setType] = useState("")
  const [query, setQuery] = useState("")

  const biz = mockDb.library.biz.find((item) => item.key === group)
  const isDesign = group === "design"
  const isNeed = group === "need"
  const headName = isDesign
    ? "设计系统"
    : isNeed
      ? "历史需求"
      : biz
        ? biz.title
        : "知识库"

  const subtitle = useMemo(() => {
    if (group === "all") {
      return `${mockDb.library.biz.length} 个业务线库 · ${filterLibraryItems("all", "", "").length} 条 · 飞书私有化轮询 3 分钟 · 归档需求自动归入对应业务线`
    }
    if (isDesign) {
      return "跨业务线共用的组件、色彩与间距 · 原型和文档都从这里取，改一处全同步"
    }
    if (isNeed) {
      return `全部已归档需求 ${filterLibraryItems("need", "", "").length} 条 · 按交付时间排 · 可被新需求直接引用`
    }
    return "业务线知识库 · 检索按库鉴权 · 归档需求自动归入本库"
  }, [group, isDesign, isNeed])

  const items = useMemo(
    () => filterLibraryItems(group, type, query),
    [group, type, query]
  )

  const handleConnect = () => {
    appToast.info("接入", "飞书真连接属 P0.5；此处仅 UI 壳")
  }

  return (
    <div className="mx-auto max-w-[1180px] px-8 pb-16 pt-[34px]">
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
        </div>
        <div className="flex gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => appToast.info("上传文件", "Wave K 接线前仅占位")}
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
          onGroupChange={(next) => {
            setGroup(next)
            setType("")
            setQuery("")
          }}
          onCreateKb={() =>
            appToast.info("新建知识库", "Wave K 起接真实建库")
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
                    {biz.title}
                  </span>
                  <span className="text-muted-foreground">{biz.desc}</span>
                  <span className="ml-auto text-muted-foreground">
                    负责人 <b className="text-foreground">{biz.owner}</b>
                  </span>
                </div>
              ) : null}

              <div className="border-b border-border px-4 py-3">
                <Input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder={
                    group === "all"
                      ? "搜全部业务线，或粘贴一段话找出处…"
                      : `在「${headName}」里搜，或粘贴一段话找出处…`
                  }
                  aria-label="搜索知识库"
                />
              </div>

              <div className="flex flex-wrap gap-1.5 border-b border-border px-4 py-2.5">
                <TypeChip
                  label="全部类型"
                  active={type === ""}
                  onClick={() => setType("")}
                />
                {mockDb.library.types.map((item) => {
                  const count = libraryTypeCount(group, item.key)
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
                emptyName={
                  !query && !type && group !== "all" ? headName : undefined
                }
                onConnect={handleConnect}
              />
            </>
          )}
        </section>
      </div>
    </div>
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
