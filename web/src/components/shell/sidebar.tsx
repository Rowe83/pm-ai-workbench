"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import {
  BookOpen,
  CalendarDays,
  HelpCircle,
  Layers,
  MessageSquare,
  Orbit,
  Search,
  Settings,
} from "lucide-react"
import { mockDb } from "@/lib/mock"
import { appToast } from "@/components/shell/app-toast"
import {
  MAIN_NAV,
  isNavActive,
  isNeedsSection,
  pendingBadgeCount,
} from "@/lib/shell/nav"
import { cn } from "@/lib/utils"

const ICONS = {
  "/today": CalendarDays,
  "/think": MessageSquare,
  "/space": Orbit,
  "/needs": Layers,
  "/library": BookOpen,
} as const

type SidebarProps = {
  onOpenSearch?: () => void
}

export const Sidebar = ({ onOpenSearch }: SidebarProps) => {
  const pathname = usePathname()
  const badge = pendingBadgeCount(mockDb.inbox.length)

  const handleSearch = () => {
    if (onOpenSearch) {
      onOpenSearch()
      return
    }
    appToast.info("搜索", "⌘K 暂不可用")
  }

  const handleHelp = () => {
    appToast.info("帮助", "主路径：首页 → 业务空间 → 待判断 → 需求工作区")
  }

  const handleUser = () => {
    appToast.info(mockDb.me.name, mockDb.me.role)
  }

  return (
    <aside
      className="flex w-full shrink-0 flex-col border-t border-[#dee6f6] bg-gradient-to-b from-[#f0f4fe] to-[#eef3fb] px-2 pb-[max(0.25rem,env(safe-area-inset-bottom))] pt-1 md:h-full md:w-[232px] md:border-r md:border-t-0 md:px-3.5 md:pb-4 md:pt-[18px]"
      aria-label="主导航"
    >
      <div className="mb-5 hidden items-center md:flex gap-2.5 px-1.5">
        <span
          className="grid h-[34px] w-[34px] place-items-center rounded-[10px] bg-gradient-to-br from-[#4259f6] to-[#1526a7] text-[12px] font-bold text-white shadow-[0_3px_8px_#3072ff24]"
          aria-hidden
        >
          知
        </span>
        <span className="text-[22px] font-bold tracking-[1px] text-[#172133]">
          知行
        </span>
      </div>

      <nav className="grid grid-cols-6 gap-0.5 md:flex md:flex-col" aria-label="主功能">
        {MAIN_NAV.map((item) => {
          const Icon = ICONS[item.href as keyof typeof ICONS]
          const active =
            item.match === "/needs"
              ? isNeedsSection(pathname)
              : isNavActive(pathname, item.match)
          return (
            <Link
              key={item.href}
              href={item.href}
              title={item.title}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex h-12 flex-col items-center justify-center gap-1 rounded-[10px] text-[11px] font-medium text-[#3b4962] transition-colors md:h-[42px] md:flex-row md:justify-start md:gap-3 md:px-[13px] md:text-[15px]",
                active
                  ? "bg-[#e0eaff] font-semibold text-[#144edc]"
                  : "hover:bg-[#e6ecf8] hover:text-[#275ce6]"
              )}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden />
              <span className="md:flex-1">{item.label}</span>
              {item.href === "/needs" && badge > 0 ? (
                <span className="ml-auto hidden md:inline min-w-[22px] rounded-[7px] bg-[#dfe9fd] px-1.5 text-center text-[12px] font-semibold leading-5 text-[#2a54cc]">
                  {badge}
                </span>
              ) : null}
            </Link>
          )
        })}
        <Link
          href="/settings"
          aria-current={isNavActive(pathname, "/settings") ? "page" : undefined}
          className="flex h-12 flex-col items-center justify-center gap-1 rounded-[10px] text-[11px] font-medium text-[#3b4962] aria-[current=page]:bg-[#e0eaff] aria-[current=page]:text-[#144edc] md:hidden"
        >
          <Settings className="size-4" aria-hidden />
          设置
        </Link>
      </nav>

      <div className="mt-auto hidden flex-col gap-0.5 md:flex border-t border-[#dfe7f2] pt-3.5">
        <button
          type="button"
          title="搜索需求、对话、资料（⌘K）"
          aria-label="打开搜索"
          onClick={handleSearch}
          className="flex h-[42px] items-center gap-3 rounded-[10px] px-[13px] text-[15px] font-medium text-[#3b4962] hover:bg-[#e6ecf8] hover:text-[#275ce6]"
        >
          <Search className="h-4 w-4 shrink-0" aria-hidden />
          搜索
          <kbd className="ml-auto text-[12px] text-[#7888a3]">⌘ K</kbd>
        </button>
        <button
          type="button"
          aria-label="帮助"
          onClick={handleHelp}
          className="flex h-[42px] items-center gap-3 rounded-[10px] px-[13px] text-[15px] font-medium text-[#3b4962] hover:bg-[#e6ecf8] hover:text-[#275ce6]"
        >
          <HelpCircle className="h-4 w-4 shrink-0" aria-hidden />
          帮助
        </button>
        <Link
          href="/settings"
          title="设置"
          aria-current={isNavActive(pathname, "/settings") ? "page" : undefined}
          className={cn(
            "flex h-[42px] items-center gap-3 rounded-[10px] px-[13px] text-[15px] font-medium transition-colors",
            isNavActive(pathname, "/settings")
              ? "bg-[#e0eaff] font-semibold text-[#144edc]"
              : "text-[#3b4962] hover:bg-[#e6ecf8] hover:text-[#275ce6]"
          )}
        >
          <Settings className="h-4 w-4 shrink-0" aria-hidden />
          设置
        </Link>
        <button
          type="button"
          aria-label={`当前用户 ${mockDb.me.name}`}
          onClick={handleUser}
          className="mt-1 flex h-[42px] items-center gap-3 rounded-[10px] px-[13px] text-[14px] text-[#3b4962] hover:bg-[#e6ecf8]"
        >
          <span
            className="h-[7px] w-[7px] shrink-0 rounded-full bg-[#1b8a5a] shadow-[0_0_0_3px_#1b8a5a22]"
            aria-hidden
          />
          {mockDb.me.name}
        </button>
      </div>
    </aside>
  )
}