"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { appToast } from "@/components/shell/app-toast"
import { ApiError } from "@/lib/api"
import { createThread } from "@/lib/think"
import { mockDb } from "@/lib/mock"

const greetingWord = () => {
  const hour = new Date().getHours()
  if (hour < 12) return "上午好"
  if (hour < 18) return "下午好"
  return "晚上好"
}

type GreetingProps = {
  pending: number
  drafts: number
}

export const Greeting = ({ pending, drafts }: GreetingProps) => {
  const router = useRouter()
  const [creating, setCreating] = useState(false)

  const handleNewChat = async () => {
    if (creating) return
    setCreating(true)
    try {
      const thread = await createThread()
      appToast.success("已新建对话")
      router.push(`/think/${thread.id}`)
    } catch (error) {
      const detail =
        error instanceof ApiError ? error.detail : "请确认 API 已启动后再试"
      appToast.error("新建失败", detail)
    } finally {
      setCreating(false)
    }
  }

  return (
    <div className="mb-5 flex items-start justify-between gap-4">
      <div>
        <h1 className="text-[28px] font-semibold tracking-tight text-foreground">
          {greetingWord()}，{mockDb.me.name}
        </h1>
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[12.5px] text-muted-foreground">
          <span>
            <b className="font-semibold text-foreground">{pending} 件事</b>
            等你处理
          </span>
          <span className="text-[#c3c8ca]" aria-hidden>
            ·
          </span>
          <span>
            <b className="font-semibold text-foreground">{drafts} 个草稿</b>
            待确认
          </span>
        </div>
      </div>
      <div className="flex shrink-0 gap-2">
        <Button asChild variant="outline" size="sm" className="h-[30px] rounded-[7px] text-[12.5px]">
          <Link href="/library">接入资料</Link>
        </Button>
        <Button
          type="button"
          size="sm"
          className="h-[30px] rounded-[7px] text-[12.5px]"
          onClick={() => void handleNewChat()}
          disabled={creating}
          aria-label="开一个对话"
        >
          {creating ? "创建中…" : "＋ 开一个对话"}
        </Button>
      </div>
    </div>
  )
}
