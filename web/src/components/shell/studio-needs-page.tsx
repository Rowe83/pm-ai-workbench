"use client"

import { useMemo } from "react"
import { useRouter } from "next/navigation"
import { StudioNeeds } from "@/components/studio/tracking"
import {
  createNeedsService,
  getStudioClient,
} from "@/lib/studio/wiring"

// 我的需求列表装配：组件经 service 自取数据并同步 URL，
// 宿主只负责导航与打开详情。
// 旧链接 ?tab=drafts 映射草稿范围；旧 pending/confirmed 概念
// 已由新列表的统一视图取代，均落到默认视图。

const initialQueryFromTab = (tab: string | undefined) =>
  tab === "drafts" ? { scope: "drafts" as const } : undefined

type StudioNeedsPageProps = {
  tab?: string
}

export const StudioNeedsPage = ({ tab }: StudioNeedsPageProps) => {
  const router = useRouter()
  const client = getStudioClient()
  const service = useMemo(() => createNeedsService(client), [client])

  const openNeed = (needId: string) => {
    router.push(`/needs/${needId}`)
  }

  return (
    <StudioNeeds
      initialQuery={initialQueryFromTab(tab)}
      syncUrl
      service={service}
      onOpenNeed={openNeed}
      className="h-full"
    />
  )
}
