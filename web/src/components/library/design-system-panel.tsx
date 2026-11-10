"use client"

import { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { appToast } from "@/components/shell/app-toast"
import { ApiError } from "@/lib/api"
import { fetchDesignSystem, type DesignSystem } from "@/lib/library"

export const DesignSystemPanel = () => {
  const [ds, setDs] = useState<DesignSystem | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    fetchDesignSystem()
      .then((data) => {
        if (!cancelled) setDs(data)
      })
      .catch((err: unknown) => {
        if (cancelled) return
        setError(err instanceof ApiError ? err.detail : "加载设计系统失败")
      })
    return () => {
      cancelled = true
    }
  }, [])

  if (error) {
    return (
      <div className="px-6 py-12 text-center text-[12.5px] text-destructive">
        {error}
      </div>
    )
  }

  if (!ds) {
    return (
      <div className="px-6 py-12 text-center text-[12.5px] text-muted-foreground">
        加载设计系统…
      </div>
    )
  }

  return (
    <div className="space-y-6 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-[14px] font-semibold">
            {ds.name}
            <span className="rounded bg-secondary px-1.5 text-[10.5px] font-medium">
              {ds.version}
            </span>
          </div>
          <p className="mt-1 text-[11.5px] text-muted-foreground">
            {ds.source} · {ds.owner} · 更新于 {ds.updated_at} · 同步 {ds.sync}
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() =>
              appToast.info("从蓝湖同步", "P0 为只读 stub；真同步属 P0.5")
            }
          >
            从蓝湖同步
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() =>
              appToast.info("用于当前原型", "请在画布侧选择应用设计系统")
            }
          >
            用于当前原型
          </Button>
        </div>
      </div>

      <section>
        <h3 className="mb-2 text-[12px] font-semibold">
          色板{" "}
          <span className="font-normal text-muted-foreground">
            原型主色只从这里取，不手填
          </span>
        </h3>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {ds.colors.map((color) => (
            <div
              key={color.name}
              className="rounded-lg border border-border px-2.5 py-2"
            >
              <span
                className="mb-2 block h-8 rounded-md"
                style={{ background: color.value }}
                aria-hidden
              />
              <div className="text-[12px] font-medium">{color.name}</div>
              <code className="text-[11px] text-muted-foreground">
                {color.value}
              </code>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h3 className="mb-2 text-[12px] font-semibold">字号阶梯</h3>
        <div className="flex flex-wrap gap-2">
          {ds.fonts.map((font) => (
            <div
              key={font.name}
              className="rounded-md border border-border px-2.5 py-1.5 text-[12px]"
            >
              <b>{font.name}</b>{" "}
              <code className="text-muted-foreground">{font.value}</code>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h3 className="mb-2 text-[12px] font-semibold">基础 token</h3>
        <ul className="space-y-1.5 text-[12.2px]">
          {ds.tokens.map((token) => (
            <li
              key={token.key}
              className="flex justify-between gap-3 rounded-md bg-muted px-2.5 py-1.5"
            >
              <span className="text-muted-foreground">{token.key}</span>
              <b>{token.value}</b>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h3 className="mb-2 text-[12px] font-semibold">
          组件{" "}
          <span className="font-normal text-muted-foreground">
            生成原型时按这套拼，不自造
          </span>
        </h3>
        <div className="flex flex-wrap gap-1.5">
          {ds.components.map((comp) => (
            <span
              key={comp}
              className="rounded bg-muted px-2 py-1 text-[11.5px] text-muted-foreground"
            >
              {comp}
            </span>
          ))}
        </div>
      </section>

      <section>
        <h3 className="mb-2 text-[12px] font-semibold">使用规则</h3>
        <ol className="space-y-2 text-[12.2px] text-muted-foreground">
          {ds.rules.map((rule, index) => (
            <li key={rule} className="flex gap-2">
              <span className="font-medium text-foreground">{index + 1}</span>
              {rule}
            </li>
          ))}
        </ol>
      </section>

      <p className="border-t border-border pt-3 text-[11.5px] text-muted-foreground">
        已被 <b className="text-foreground">{ds.usage.needs}</b> 条需求、
        <b className="text-foreground">{ds.usage.protos}</b> 版原型引用；UI
        定稿若改了规范，这里会显示「有更新」。
      </p>
    </div>
  )
}
