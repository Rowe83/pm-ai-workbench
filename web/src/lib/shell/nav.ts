export type MainNavItem = {
  href: string
  label: string
  title: string
  match: string
}

export const MAIN_NAV: MainNavItem[] = [
  {
    href: "/today",
    label: "首页",
    title: "首页：今天该处理什么",
    match: "/today",
  },
  {
    href: "/think",
    label: "聊需求",
    title: "聊需求：把模糊想法聊成结论",
    match: "/think",
  },
  {
    href: "/space",
    label: "业务空间",
    title: "业务空间：查规则、看依据",
    match: "/space",
  },
  {
    href: "/needs",
    label: "我的需求",
    title: "我的需求：先判断，再进入流水线",
    match: "/needs",
  },
  {
    href: "/library",
    label: "知识库",
    title: "知识库：找依据、看资料从哪来",
    match: "/library",
  },
]

export const isNavActive = (pathname: string, match: string): boolean =>
  pathname === match || pathname.startsWith(`${match}/`)

export const isNeedsSection = (pathname: string): boolean =>
  isNavActive(pathname, "/needs") ||
  isNavActive(pathname, "/make") ||
  pathname.startsWith("/design/")

export const pendingBadgeCount = (inboxLength: number): number =>
  inboxLength > 0 ? inboxLength : 0

export type NeedsTab = "pending" | "confirmed"

export const parseNeedsTab = (value: string | undefined): NeedsTab =>
  value === "confirmed" ? "confirmed" : "pending"