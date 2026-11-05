"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import {
  BookOpen,
  CalendarDays,
  HelpCircle,
  Inbox,
  Layers,
  MessageSquare,
  Search,
  Settings,
} from "lucide-react"
import { mockDb } from "@/lib/mock"
import { appToast } from "@/components/shell/app-toast"
import { cn } from "@/lib/utils"

type NavItem = {
  href: string
  label: string
  title: string
  match: string
  icon: typeof CalendarDays
  badge?: number
}

const mainNav: NavItem[] = [
  {
    href: "/today",
    label: "首页",
    title: "首页：今天该处理什么",
    match: "/today",
    icon: CalendarDays,
  },
  {
    href: "/think",
    label: "聊需求",
    title: "聊需求：把模糊想法聊成结论",
    match: "/think",
    icon: MessageSquare,
  },
  {
    href: "/make",
    label: "需求池",
    title: "需求池：一条需求一条流水线",
    match: "/make",
    icon: Layers,
  },
  {
    href: "/library",
    label: "知识库",
    title: "知识库：找依据、看资料从哪来",
    match: "/library",
    icon: BookOpen,
  },
  {
    href: "/inbox",
    label: "收集箱",
    title: "收集箱：还没判断做不做的线索",
    match: "/inbox",
    icon: Inbox,
    badge: mockDb.inbox.length,
  },
]

const isActive = (pathname: string, match: string) =>
  pathname === match || pathname.startsWith(`${match}/`)

type SidebarProps = {
  onOpenSearch?: () => void
}

export const Sidebar = ({ onOpenSearch }: SidebarProps) => {
  const pathname = usePathname()

  const handleSearch = () => {
    if (onOpenSearch) {
      onOpenSearch()
      return
    }
    appToast.info("搜索", "⌘K 暂不可用")
  }

  const handleHelp = () => {
    appToast.info("帮助", "快捷键与用法说明将在后续补齐")
  }

  const handleUser = () => {
    appToast.info(mockDb.me.name, mockDb.me.role)
  }

  return (
    <aside
      className="flex h-full w-[204px] shrink-0 flex-col px-2.5 pb-3 pt-3.5"
      aria-label="主导航"
    >
      <div className="mb-3.5 flex items-center gap-2 px-2">
        <span
          className="grid h-6 w-6 place-items-center rounded-[7px] bg-gradient-to-br from-[#5b5bea] to-[#8b7bf5] text-[10px] font-bold tracking-wide text-white"
          aria-hidden
        >
          PM
        </span>
        <span className="text-[13px] font-semibold tracking-wide text-foreground">
          工作台
        </span>
      </div>

      <nav className="flex flex-col gap-0.5" aria-label="主功能">
        {mainNav.map((item) => {
          const Icon = item.icon
          const active = isActive(pathname, item.match)
          return (
            <Link
              key={item.href}
              href={item.href}
              title={item.title}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex h-8 items-center gap-2.5 rounded-lg px-2.5 text-[12.8px] font-normal text-muted-foreground transition-[background,color,transform] duration-100 active:scale-[0.97]",
                active
                  ? "bg-sidebar-active font-medium text-foreground"
                  : "hover:bg-sidebar-hover hover:text-foreground"
              )}
            >
              <Icon
                className={cn(
                  "h-4 w-4 shrink-0",
                  active ? "stroke-[1.7] text-foreground" : "stroke-[1.3]"
                )}
                aria-hidden
              />
              <span className="flex-1">{item.label}</span>
              {item.badge !== undefined && item.badge > 0 ? (
                <span className="ml-auto rounded-[9px] bg-[#e05252] px-1.5 text-[10.5px] font-semibold leading-[15px] text-white">
                  {item.badge}
                </span>
              ) : null}
            </Link>
          )
        })}
      </nav>

      <div className="mt-auto flex flex-col gap-0.5 pt-2.5">
        <button
          type="button"
          title="搜索需求、对话、资料（⌘K）"
          aria-label="打开搜索"
          onClick={handleSearch}
          className="flex h-[31px] items-center gap-2.5 rounded-lg px-2.5 text-[12.6px] text-muted-foreground transition-[background,color,transform] duration-100 hover:bg-sidebar-hover hover:text-foreground active:scale-[0.97]"
        >
          <Search className="h-4 w-4 shrink-0 stroke-[1.3]" aria-hidden />
          搜索
        </button>
        <button
          type="button"
          aria-label="帮助"
          onClick={handleHelp}
          className="flex h-[31px] items-center gap-2.5 rounded-lg px-2.5 text-[12.6px] text-muted-foreground transition-[background,color,transform] duration-100 hover:bg-sidebar-hover hover:text-foreground active:scale-[0.97]"
        >
          <HelpCircle className="h-4 w-4 shrink-0 stroke-[1.3]" aria-hidden />
          帮助
        </button>
        <Link
          href="/settings"
          title="设置"
          aria-current={isActive(pathname, "/settings") ? "page" : undefined}
          className={cn(
            "flex h-[31px] items-center gap-2.5 rounded-lg px-2.5 text-[12.6px] transition-[background,color,transform] duration-100 active:scale-[0.97]",
            isActive(pathname, "/settings")
              ? "bg-sidebar-active font-medium text-foreground"
              : "text-muted-foreground hover:bg-sidebar-hover hover:text-foreground"
          )}
        >
          <Settings
            className={cn(
              "h-4 w-4 shrink-0",
              isActive(pathname, "/settings")
                ? "stroke-[1.7] text-foreground"
                : "stroke-[1.3]"
            )}
            aria-hidden
          />
          设置
        </Link>
        <button
          type="button"
          aria-label={`当前用户 ${mockDb.me.name}`}
          onClick={handleUser}
          className="mt-1 flex h-[34px] items-center gap-2.5 rounded-lg px-2.5 text-[12.5px] text-foreground transition-[background,transform] duration-100 hover:bg-sidebar-hover active:scale-[0.97]"
        >
          <span
            className="h-[7px] w-[7px] shrink-0 rounded-full bg-success shadow-[0_0_0_3px_rgba(37,169,122,0.12)]"
            aria-hidden
          />
          {mockDb.me.name}
        </button>
      </div>
    </aside>
  )
}
