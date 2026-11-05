"use client"

import { GitBranch, Network } from "lucide-react"
import { appToast } from "@/components/shell/app-toast"
import { cn } from "@/lib/utils"

type ToolCard = {
  id: string
  name: string
  desc: string
  enabled: boolean
  bg: string
  color: string
  icon: typeof Network
}

const tools: ToolCard[] = [
  {
    id: "flow",
    name: "流程图",
    desc: "拖节点、连箭头，把业务流程画清楚",
    enabled: true,
    bg: "#eef4ff",
    color: "#3b6fd4",
    icon: GitBranch,
  },
  {
    id: "mind",
    name: "思维导图",
    desc: "一个中心往外长，把想法摊开再收拢",
    enabled: true,
    bg: "#f1ecfe",
    color: "#6b5bd2",
    icon: Network,
  },
  {
    id: "board",
    name: "白板",
    desc: "自由画布，贴原型截图和批注",
    enabled: false,
    bg: "#fff2e8",
    color: "#c47c07",
    icon: Network,
  },
  {
    id: "journey",
    name: "用户旅程图",
    desc: "阶段 × 触点 × 情绪，定位断点",
    enabled: false,
    bg: "#eaf7f1",
    color: "#1a7d59",
    icon: GitBranch,
  },
]

export const ToolShelf = () => {
  const handleManage = () => {
    appToast.info("管理插件", "工具台插件管理将在后续接入")
  }

  const handleOpen = (tool: ToolCard) => {
    if (tool.enabled) {
      appToast.info(tool.name, "工具页将在后续微任务接入")
      return
    }
    appToast.info(`安装 ${tool.name}`, "安装流程暂为占位")
  }

  return (
    <section className="mb-7" aria-labelledby="today-tools">
      <div className="mb-2.5 flex items-center justify-between">
        <h2
          id="today-tools"
          className="text-[12.5px] font-semibold text-foreground"
        >
          工具台
        </h2>
        <button
          type="button"
          onClick={handleManage}
          className="text-[11.5px] text-muted-foreground transition-colors hover:text-foreground"
          aria-label="管理插件"
        >
          管理插件 ›
        </button>
      </div>
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {tools.map((tool) => {
          const Icon = tool.icon
          return (
            <button
              key={tool.id}
              type="button"
              onClick={() => handleOpen(tool)}
              className={cn(
                "flex items-center gap-3 rounded-[10px] border border-[#f0f0f0] px-4 py-3.5 text-left transition-colors hover:border-[#dedede] hover:bg-[#fcfcfc]",
                !tool.enabled && "bg-[#fcfcfc]"
              )}
              aria-label={tool.enabled ? `打开${tool.name}` : `安装${tool.name}`}
            >
              <span
                className="grid h-9 w-9 shrink-0 place-items-center rounded-lg"
                style={{
                  background: tool.bg,
                  color: tool.color,
                  opacity: tool.enabled ? 1 : 0.8,
                }}
                aria-hidden
              >
                <Icon className="h-4 w-4" />
              </span>
              <span className="min-w-0 flex-1">
                <span
                  className={cn(
                    "flex items-center gap-2 text-[12.8px]",
                    tool.enabled
                      ? "font-semibold text-foreground"
                      : "font-medium text-[#6b6b6b]"
                  )}
                >
                  {tool.name}
                  {tool.enabled ? (
                    <span className="rounded px-1 text-[10px] font-medium text-success">
                      已启用
                    </span>
                  ) : null}
                </span>
                <span
                  className={cn(
                    "mt-0.5 block text-[11.5px]",
                    tool.enabled ? "text-muted-foreground" : "text-[#adadad]"
                  )}
                >
                  {tool.desc}
                </span>
              </span>
              <span className="shrink-0 text-[11.5px] text-muted-foreground">
                {tool.enabled ? "打开 ›" : "＋ 安装"}
              </span>
            </button>
          )
        })}
      </div>
    </section>
  )
}
