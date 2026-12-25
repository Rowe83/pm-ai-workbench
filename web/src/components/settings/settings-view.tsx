"use client"

import { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { appToast } from "@/components/shell/app-toast"
import { ShellPage } from "@/components/shell/shell-page"
import { ApiError, apiFetch } from "@/lib/api"
import { mockDb } from "@/lib/mock"
import { cn } from "@/lib/utils"

type AiStatus = {
  mode: string
  model: string
  base_url_configured: boolean
  has_api_key: boolean
}

type AiPing = {
  ok: boolean
  mode: string
  model: string
  latency_ms: number
  detail: string
}

type SettingsSection = "model" | "comp" | "conn" | "data"

const SECTIONS: { key: SettingsSection; label: string }[] = [
  { key: "model", label: "模型与供应商" },
  { key: "comp", label: "合规与审计" },
  { key: "conn", label: "连接器" },
  { key: "data", label: "数据导出" },
]

export const SettingsView = () => {
  const [section, setSection] = useState<SettingsSection>("model")
  const [aiStatus, setAiStatus] = useState<AiStatus | null>(null)
  const [pinging, setPinging] = useState(false)
  const { settings } = mockDb

  useEffect(() => {
    let cancelled = false
    apiFetch<AiStatus>("/api/v1/ai/status")
      .then((data) => {
        if (!cancelled) setAiStatus(data)
      })
      .catch(() => {
        if (!cancelled) setAiStatus(null)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const handleTestGateway = async () => {
    setPinging(true)
    try {
      const result = await apiFetch<AiPing>("/api/v1/ai/ping", { method: "POST" })
      appToast.info(
        result.ok ? "连接正常" : "连接异常",
        `${result.mode} · ${result.model} · ${result.latency_ms}ms`
      )
    } catch (error) {
      const detail = error instanceof ApiError ? error.detail : "请检查 API / Gateway 配置"
      appToast.info("测试失败", detail)
    } finally {
      setPinging(false)
    }
  }

  return (
    <ShellPage>
      <div className="mb-6">
        <div className="text-[12px] text-muted-foreground">设置</div>
        <h1 className="mt-1 text-[22px] font-semibold tracking-tight">设置</h1>
        <p className="mt-1 text-[12.8px] text-muted-foreground">
          只放配置项 · 操作类动作回到对应工作面。业务空间接入尚未接通。
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-[200px_minmax(0,1fr)]">
        <nav
          className="rounded-xl border border-border bg-background p-2"
          aria-label="设置分区"
        >
          {SECTIONS.map((item) => (
            <button
              key={item.key}
              type="button"
              className={cn(
                "mb-0.5 flex w-full rounded-lg px-3 py-2 text-left text-[12.8px]",
                section === item.key
                  ? "bg-secondary font-medium text-foreground"
                  : "text-muted-foreground hover:bg-muted"
              )}
              onClick={() => setSection(item.key)}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <section className="rounded-xl border border-border bg-background p-5 text-[12.5px]">
          {section === "model" ? (
            <div className="space-y-4">
              <p className="rounded-md bg-muted px-3 py-2 text-muted-foreground">
                当前生效：AiGatewayAdapter · mode=
                <b className="text-foreground">
                  {aiStatus?.mode ?? "…"}
                </b>
                {" · "}
                model=
                <b className="text-foreground">
                  {aiStatus?.model || "未配置"}
                </b>
                {" · "}Key 不下发前端
              </p>
              <div>
                <div className="font-medium text-foreground">供应商</div>
                <p className="text-[11.5px] text-muted-foreground">
                  OpenAI 兼容协议 · 业务只经 AiGatewayAdapter（stub / live）
                </p>
                <ul className="mt-3 space-y-2">
                  <li className="flex flex-wrap items-center gap-2">
                    <span
                      className={cn(
                        "h-2 w-2 rounded-full",
                        aiStatus ? "bg-success" : "bg-muted-foreground"
                      )}
                      aria-hidden
                    />
                    <span>OpenAI 兼容 · AiGateway</span>
                    <span
                      className={cn(
                        "rounded px-1.5 text-[10.5px]",
                        aiStatus
                          ? "bg-success/10 text-success"
                          : "bg-muted text-muted-foreground"
                      )}
                    >
                      {aiStatus ? `mode=${aiStatus.mode}` : "未探测"}
                    </span>
                    <button
                      type="button"
                      className="text-[12px] text-primary underline disabled:opacity-50"
                      disabled={pinging}
                      onClick={handleTestGateway}
                    >
                      {pinging ? "测试中…" : "测试"}
                    </button>
                  </li>
                  {settings.models.providers
                    .filter((provider) => !provider.includes("OpenAI"))
                    .map((provider) => (
                      <li
                        key={provider}
                        className="flex flex-wrap items-center gap-2"
                      >
                        <span
                          className="h-2 w-2 rounded-full bg-muted-foreground"
                          aria-hidden
                        />
                        <span>{provider}</span>
                        <span className="rounded bg-muted px-1.5 text-[10.5px] text-muted-foreground">
                          占位
                        </span>
                      </li>
                    ))}
                </ul>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="mt-3"
                  onClick={() =>
                    appToast.info(
                      "添加供应商",
                      "改 PM_AI_GATEWAY_* 环境变量；后续切 LiteLLM 只改 base_url"
                    )
                  }
                >
                  ＋ 添加供应商
                </Button>
              </div>
            </div>
          ) : null}

          {section === "comp" ? (
            <div className="space-y-4">
              <p className="rounded-md bg-muted px-3 py-2 text-muted-foreground">
                L3 机密内容：仅 {settings.compliance.l3} · 云端模型已禁用
              </p>
              <div className="space-y-1 leading-7 text-muted-foreground">
                <div>L1 公开 → 任意已接入模型</div>
                <div>L2 内部 → 白名单供应商</div>
                <div>
                  L3 机密 → <b className="text-foreground">仅私有部署模型</b>
                </div>
                <div>L4 个人信息 → 先脱敏再处理</div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                <div>
                  <div className="font-medium text-foreground">红线词表</div>
                  <div className="text-[11.5px] text-muted-foreground">
                    {settings.compliance.redwords} 条
                  </div>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => appToast.info("词表管理", "P0 只读占位")}
                >
                  管理词表
                </Button>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-medium text-foreground">审计流水</div>
                  <div className="text-[11.5px] text-muted-foreground">
                    今日 {settings.compliance.audits} 条跨级使用
                  </div>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => appToast.info("审计导出", "P0 只读占位")}
                >
                  查看并导出
                </Button>
              </div>
            </div>
          ) : null}

          {section === "conn" ? (
            <div className="space-y-4">
              <p className="rounded-md bg-muted px-3 py-2 text-muted-foreground">
                飞书（私有化部署）· 轮询 3 分钟 · 用户身份代理
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className="h-2 w-2 rounded-full bg-warning"
                  aria-hidden
                />
                <span className="text-muted-foreground">
                  {settings.connector.detail}
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    appToast.info("重连飞书", "真连接属 P0.5")
                  }
                >
                  重连
                </Button>
              </div>
              <p className="text-[11.5px] text-muted-foreground">
                同步范围：{settings.connector.scope}
              </p>
              <div>
                <div className="font-medium text-foreground">权限模式</div>
                <div className="mt-2 space-y-1.5 text-muted-foreground">
                  <label className="flex items-center gap-2">
                    <input type="radio" name="pm" defaultChecked disabled />
                    用户身份代理（推荐）
                  </label>
                  <label className="flex items-center gap-2">
                    <input type="radio" name="pm" disabled />
                    应用身份 + 文档级 ACL
                  </label>
                </div>
              </div>
              <div>
                <div className="font-medium text-foreground">MCP 连接器</div>
                <ul className="mt-2 space-y-1 text-muted-foreground">
                  <li>· 知识库检索（只读）✓</li>
                  <li>· 需求查询（只读）✓</li>
                  <li>· PRD 草稿生成（需授权）✓</li>
                </ul>
              </div>
            </div>
          ) : null}

          {section === "data" ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="font-medium text-foreground">全量导出</div>
                  <p className="mt-1 text-[11.5px] text-muted-foreground">
                    对话/笔记/需求/原型/文档，导出后可在其他工具还原 ≥95%
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    appToast.info("导出", "P0 只读占位，不写真实文件")
                  }
                >
                  导出全部（MD + JSON）
                </Button>
              </div>
              <div className="border-t border-border pt-3 text-muted-foreground leading-7">
                <div className="font-medium text-foreground">删除语义</div>
                删除知识源 → 条目软删，引用标记失效
                <br />
                删除需求 → 原型/文档一并归档，不物理删除
                <div className="mt-3">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="text-destructive"
                    onClick={() =>
                      appToast.info("清理归档", "P0 不做破坏性操作")
                    }
                  >
                    清理已归档（30 天前）
                  </Button>
                </div>
              </div>
            </div>
          ) : null}
        </section>
      </div>
    </ShellPage>
  )
}
