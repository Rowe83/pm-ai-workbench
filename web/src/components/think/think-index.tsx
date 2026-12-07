"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { appToast } from "@/components/shell/app-toast"
import { ShellPage } from "@/components/shell/shell-page"
import { ApiError } from "@/lib/api"
import { createThread, listThreads } from "@/lib/think"

type IndexState = "loading" | "empty" | "error"

const errorMessage = (error: unknown): string =>
  error instanceof ApiError ? error.detail : "请稍后重试"

export const ThinkIndex = () => {
  const router = useRouter()
  const [state, setState] = useState<IndexState>("loading")

  useEffect(() => {
    let cancelled = false
    listThreads()
      .then((list) => {
        if (cancelled) return
        const first = list.items[0]
        if (first) {
          router.replace(`/think/${first.id}`)
          return
        }
        setState("empty")
      })
      .catch(() => {
        if (!cancelled) setState("error")
      })
    return () => {
      cancelled = true
    }
  }, [router])

  const handleCreate = async () => {
    try {
      const created = await createThread()
      router.replace(`/think/${created.id}`)
    } catch (error) {
      appToast.error("新建失败", errorMessage(error))
    }
  }

  if (state === "loading") {
    return (
      <ShellPage className="py-10">
        <p className="text-xs text-muted-foreground" role="status">
          加载对话中…
        </p>
      </ShellPage>
    )
  }

  return (
    <ShellPage className="py-10">
      <h1 className="text-base font-semibold">
        {state === "empty" ? "还没有对话" : "对话加载失败"}
      </h1>
      <p className="mt-2 text-xs text-muted-foreground">
        {state === "empty"
          ? "新建一条，从一个问题开始聊。"
          : "无法连接服务，请确认 API 已启动后刷新重试。"}
      </p>
      {state === "empty" ? (
        <Button
          type="button"
          className="mt-4"
          size="sm"
          onClick={() => void handleCreate()}
        >
          新建对话
        </Button>
      ) : null}
    </ShellPage>
  )
}
