# 知行壳与信息架构 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. **Human Pass 每个 Task 后停。** 未经用户明确要求不要 `git commit`。

**Goal:** 把工作台换成知行 Aurora 壳与新信息架构，合并收集箱到「我的需求」，业务空间与依据/进展先占位，现有对话/知识库/文档/画布能力不回退。

**Architecture:** Aurora 色值写入 `globals.css` Tailwind 令牌；侧栏与路由按 `docs/prototype-combined` 改 IA。`/needs` 复用现有 InboxView / MakeList。`/inbox` 与 `/make` 列表 redirect。深视图新增 evidence/progress 占位。不改后端、不接 Open Design。

**Tech Stack:** Next.js App Router · Tailwind · shadcn/ui · Vitest · `renderToStaticMarkup`

**Spec:** [`../specs/2026-12-25-zhixing-shell-ia-design.md`](../specs/2026-12-25-zhixing-shell-ia-design.md)

## Global Constraints

- TypeScript 严格模式，禁止 `any`
- 样式只用 Tailwind + 现有 shadcn；禁止把 `docs/prototype-combined/*.css` 整文件搬进 `web/`；禁止新增 CSS Modules
- 单文件不超过 500 行
- 不改 `AiGatewayAdapter`；本轮不新增 API 与数据表
- 品牌文案统一「知行」；页面标题 `知行`
- 主导航：首页 `/today`、聊需求 `/think`、业务空间 `/space`、我的需求 `/needs`、知识库 `/library`
- `/inbox` → `/needs?tab=pending`；`/make` 列表 → `/needs?tab=confirmed`；`/make/:id` 保持
- `/needs` 无 `tab` 或 `tab=pending` → 待判断；`tab=confirmed` → 已确认；其它值回落待判断
- 待判断复用收集箱：打标、去重提示、重算 RICE、去聊需求、录入
- 需求页签顺序：结论、依据、进展、UI 设计、图、需求文档、交付包
- 依据/进展占位文案固定为「后续接入业务空间后在此展示」
- 本轮保留 `/design/:id` Proto DSL 画布
- 首页区块仍为问候 / 继续 / 待办 / 工具台
- 每个 Task 结束后 Human Pass；未确认不开始下一 Task
- 提交仅在用户明确要求时执行

## File map

| Path | Responsibility |
|------|----------------|
| `web/src/lib/shell/nav.ts` | 主导航、高亮、角标、needs tab 解析 |
| `web/src/lib/shell/nav.test.ts` | 导航与 tab 单测 |
| `web/src/app/globals.css` | Aurora HSL 令牌与焦点环 |
| `web/src/app/layout.tsx` | 标题「知行」 |
| `web/src/components/shell/sidebar.tsx` | 品牌、五项导航、角标 |
| `web/src/components/shell/shell-chrome.tsx` | 外壳底色与主栏 |
| `web/src/components/shell/shell-page.tsx` | 页面宽度 1160px |
| `web/src/components/ui/button.tsx` | 主按钮圆角 |
| `web/src/app/(shell)/needs/page.tsx` | 我的需求 |
| `web/src/components/needs/needs-view.tsx` | 页头 + 待判断/已确认页签 |
| `web/src/app/(shell)/space/page.tsx` | 业务空间占位 |
| `web/src/components/space/space-placeholder.tsx` | 占位内容 |
| `web/src/app/(shell)/inbox/page.tsx` | redirect 待判断 |
| `web/src/app/(shell)/make/page.tsx` | redirect 已确认 |
| `web/src/components/inbox/inbox-view.tsx` | `embedded` 待判断列表 |
| `web/src/components/need-workspace/make-list.tsx` | `embedded` 已确认列表 |
| `web/src/lib/mock/search.ts` | 待判断分组与 href |
| `web/src/lib/mock/db.ts` | 首页待办 href/文案 |
| `web/src/lib/needs/deep-tab.ts` | DeepTabKey 含 evidence/progress |
| `web/src/components/need-workspace/need-tab-placeholder.tsx` | 依据/进展占位 |
| `web/src/components/need-workspace/deep-tabs.tsx` | 新页签 |
| `web/src/app/(shell)/make/[id]/page.tsx` | isDeepTab 扩展 |
| `web/src/components/need-workspace/api-need-workspace.tsx` | API 需求占位 tab + 文案 |
| `README.md` / `.cursorrules` / `.gitignore` | 交互源指针 |

---

### Task 1: Aurora 令牌、外壳、侧栏品牌与导航

**Files:**
- Create: `web/src/lib/shell/nav.ts`
- Create: `web/src/lib/shell/nav.test.ts`
- Modify: `web/src/app/globals.css`
- Modify: `web/src/app/layout.tsx`
- Modify: `web/src/components/shell/sidebar.tsx`
- Modify: `web/src/components/shell/shell-chrome.tsx`
- Modify: `web/src/components/shell/shell-page.tsx`
- Modify: `web/src/components/ui/button.tsx`

**Interfaces:**
- Consumes: `mockDb.inbox.length`（侧栏角标）
- Produces:
  - `export type MainNavItem = { href: string; label: string; title: string; match: string }`
  - `export const MAIN_NAV: MainNavItem[]`
  - `export const isNavActive(pathname: string, match: string): boolean`
  - `export const isNeedsSection(pathname: string): boolean`
  - `export const pendingBadgeCount(inboxLength: number): number`
  - `export type NeedsTab = "pending" | "confirmed"`
  - `export const parseNeedsTab(value: string | undefined): NeedsTab`

- [ ] **Step 1: Write the failing test**

Create `web/src/lib/shell/nav.test.ts`:

```ts
import { describe, expect, it } from "vitest"
import {
  MAIN_NAV,
  isNavActive,
  isNeedsSection,
  parseNeedsTab,
  pendingBadgeCount,
} from "./nav"

describe("zhixing shell nav", () => {
  it("lists five main items in prototype order", () => {
    expect(MAIN_NAV.map((item) => item.label)).toEqual([
      "首页",
      "聊需求",
      "业务空间",
      "我的需求",
      "知识库",
    ])
    expect(MAIN_NAV.map((item) => item.href)).toEqual([
      "/today",
      "/think",
      "/space",
      "/needs",
      "/library",
    ])
  })

  it("highlights needs for list, workspace, and canvas", () => {
    expect(isNeedsSection("/needs")).toBe(true)
    expect(isNeedsSection("/make/d1")).toBe(true)
    expect(isNeedsSection("/design/d1")).toBe(true)
    expect(isNeedsSection("/today")).toBe(false)
    expect(isNavActive("/think/t1", "/think")).toBe(true)
  })

  it("parses needs tab and badge", () => {
    expect(parseNeedsTab(undefined)).toBe("pending")
    expect(parseNeedsTab("pending")).toBe("pending")
    expect(parseNeedsTab("confirmed")).toBe("confirmed")
    expect(parseNeedsTab("other")).toBe("pending")
    expect(pendingBadgeCount(0)).toBe(0)
    expect(pendingBadgeCount(3)).toBe(3)
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd web && npx vitest run src/lib/shell/nav.test.ts`

Expected: FAIL with `Cannot find module './nav'`

- [ ] **Step 3: Write minimal implementation**

Create `web/src/lib/shell/nav.ts`:

```ts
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
```

Replace `web/src/app/globals.css` with:

```css
@tailwind base;
@tailwind components;
@tailwind utilities;

@layer base {
  :root {
    /* Aurora 2.3 — docs/prototype-combined/aurora.css */
    --background: 220 100% 99%;
    --foreground: 219 46% 14%;

    --card: 0 0% 100%;
    --card-foreground: 219 46% 14%;

    --popover: 0 0% 100%;
    --popover-foreground: 219 46% 14%;

    --primary: 224 80% 53%;
    --primary-foreground: 0 0% 100%;

    --secondary: 220 45% 96%;
    --secondary-foreground: 219 46% 14%;

    --muted: 218 40% 96%;
    --muted-foreground: 218 19% 40%;

    --accent: 222 70% 94%;
    --accent-foreground: 224 80% 40%;

    --destructive: 358 65% 56%;
    --destructive-foreground: 0 0% 100%;

    --border: 216 32% 92%;
    --input: 218 40% 90%;
    --ring: 228 100% 75%;

    --sidebar: 222 55% 96%;
    --sidebar-foreground: 218 24% 31%;
    --sidebar-hover: 220 45% 94%;
    --sidebar-active: 222 100% 94%;

    --success: 152 67% 32%;
    --success-foreground: 0 0% 100%;

    --warning: 32 92% 39%;
    --warning-foreground: 0 0% 100%;

    --radius: 0.7rem;
  }

  * {
    @apply border-border;
  }

  html,
  body {
    @apply h-full;
  }

  body {
    @apply text-foreground font-sans antialiased text-[15px] leading-relaxed;
    background:
      radial-gradient(ellipse 65% 420px at 87% -180px, #e6f1ff, transparent),
      #fcfdff;
  }

  :focus-visible {
    outline: 3px solid #8096ff;
    outline-offset: 2px;
  }
}
```

Update `web/src/app/layout.tsx` metadata:

```ts
export const metadata: Metadata = {
  title: "知行",
  description: "面向产品经理的知行工作台",
}
```

Replace `web/src/components/shell/sidebar.tsx` with:

```tsx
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
      className="flex h-full w-[232px] shrink-0 flex-col border-r border-[#dee6f6] bg-gradient-to-b from-[#f0f4fe] to-[#eef3fb] px-3.5 pb-4 pt-[18px]"
      aria-label="主导航"
    >
      <div className="mb-5 flex items-center gap-2.5 px-1.5">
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

      <nav className="flex flex-col gap-0.5" aria-label="主功能">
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
                "flex h-[42px] items-center gap-3 rounded-[10px] px-[13px] text-[15px] font-medium text-[#3b4962] transition-colors",
                active
                  ? "bg-[#e0eaff] font-semibold text-[#144edc]"
                  : "hover:bg-[#e6ecf8] hover:text-[#275ce6]"
              )}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden />
              <span className="flex-1">{item.label}</span>
              {item.href === "/needs" && badge > 0 ? (
                <span className="ml-auto min-w-[22px] rounded-[7px] bg-[#dfe9fd] px-1.5 text-center text-[12px] font-semibold leading-5 text-[#2a54cc]">
                  {badge}
                </span>
              ) : null}
            </Link>
          )
        })}
      </nav>

      <div className="mt-auto flex flex-col gap-0.5 border-t border-[#dfe7f2] pt-3.5">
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
```

Replace `web/src/components/shell/shell-chrome.tsx` return:

```tsx
  return (
    <div className="flex h-dvh overflow-hidden">
      <Sidebar onOpenSearch={() => setSearchOpen(true)} />
      <div className="flex min-w-0 flex-1 flex-col">
        <main id="app" className="flex min-h-0 flex-1 flex-col overflow-auto">
          {children}
        </main>
      </div>
      <CommandSearch open={searchOpen} onOpenChange={setSearchOpen} />
    </div>
  )
```

Replace `web/src/components/shell/shell-page.tsx` padding classes:

```tsx
      tight ? "w-full p-0" : "w-full max-w-[1160px] px-10 pb-[72px] pt-7",
```

In `web/src/components/ui/button.tsx`, change the cva base radius and default size:

```ts
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-[10px] text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
```

```ts
        default: "h-9 px-4 py-2",
        sm: "h-8 rounded-[10px] px-3 text-xs",
```

- [ ] **Step 4: Run tests**

Run: `cd web && npx vitest run src/lib/shell/nav.test.ts`

Expected: PASS (3 tests)

- [ ] **Step 5: Manual check**

Run: `cd web && npm run dev`

Open `http://localhost:3000/today`. Confirm logo「知」「知行」、五项导航、侧栏约 232px、主色蓝。`/needs` 与 `/space` 此时可以 404，下一 Task 补路由。

- [ ] **Step 6: Human Pass**

停下，列出改动文件，等人确认后再做 Task 2。用户要求提交时再用：

```bash
git add web/src/lib/shell/nav.ts web/src/lib/shell/nav.test.ts web/src/app/globals.css web/src/app/layout.tsx web/src/components/shell/sidebar.tsx web/src/components/shell/shell-chrome.tsx web/src/components/shell/shell-page.tsx web/src/components/ui/button.tsx
git commit -m "$(cat <<'EOF'
feat(shell): apply Zhixing Aurora chrome and nav

EOF
)"
```

---

### Task 2: `/needs`、`/space`、旧路由重定向

**Files:**
- Create: `web/src/app/(shell)/needs/page.tsx`
- Create: `web/src/components/needs/needs-view.tsx`
- Create: `web/src/app/(shell)/space/page.tsx`
- Create: `web/src/components/space/space-placeholder.tsx`
- Modify: `web/src/app/(shell)/inbox/page.tsx`
- Modify: `web/src/app/(shell)/make/page.tsx`
- Test: `web/src/lib/shell/nav.test.ts`（Task 1 已覆盖 `parseNeedsTab`）

**Interfaces:**
- Consumes: `parseNeedsTab(value: string | undefined): NeedsTab` from Task 1
- Produces:
  - `NeedsView({ tab }: { tab?: string })`
  - `SpacePlaceholder()`
  - `/needs`、`/space` 可访问；`/inbox`、`/make` redirect

- [ ] **Step 1: Write NeedsView and Space pages（本 Task 以路由交付为主，tab 解析已有单测）**

Create `web/src/components/needs/needs-view.tsx`:

```tsx
"use client"

import Link from "next/link"
import { ShellPage } from "@/components/shell/shell-page"
import { parseNeedsTab } from "@/lib/shell/nav"
import { cn } from "@/lib/utils"

type NeedsViewProps = {
  tab?: string
}

export const NeedsView = ({ tab }: NeedsViewProps) => {
  const current = parseNeedsTab(tab)

  return (
    <ShellPage>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="text-[14px] font-medium text-[#5e6c81]">
            <Link href="/today" className="hover:text-primary">
              首页
            </Link>
            {" / 我的需求"}
          </div>
          <h1 className="mt-1 text-[28px] font-semibold tracking-tight">
            我的需求
          </h1>
          <p className="mt-1.5 text-[15px] text-muted-foreground">
            未确认的问题停在待判断。确认后才进入流水线。
          </p>
        </div>
      </div>
      <div className="mb-4 flex w-fit gap-1 rounded-[10px] bg-[#edf1f8] p-[3px]">
        <Link
          href="/needs?tab=pending"
          className={cn(
            "inline-flex h-8 items-center rounded-lg px-3 text-[13px] text-[#536079]",
            current === "pending" && "bg-white font-semibold text-[#131e33] shadow-sm"
          )}
          aria-current={current === "pending" ? "page" : undefined}
        >
          待判断
        </Link>
        <Link
          href="/needs?tab=confirmed"
          className={cn(
            "inline-flex h-8 items-center rounded-lg px-3 text-[13px] text-[#536079]",
            current === "confirmed" &&
              "bg-white font-semibold text-[#131e33] shadow-sm"
          )}
          aria-current={current === "confirmed" ? "page" : undefined}
        >
          已确认
        </Link>
      </div>
      <p className="text-[14px] text-muted-foreground">
        {current === "pending" ? "待判断列表将在下一任务接入。" : "已确认列表将在下一任务接入。"}
      </p>
    </ShellPage>
  )
}
```

Create `web/src/app/(shell)/needs/page.tsx`:

```tsx
import { NeedsView } from "@/components/needs/needs-view"

type NeedsPageProps = {
  searchParams: Promise<{ tab?: string }>
}

export default async function NeedsPage({ searchParams }: NeedsPageProps) {
  const { tab } = await searchParams
  return <NeedsView tab={tab} />
}
```

Create `web/src/components/space/space-placeholder.tsx`:

```tsx
import Link from "next/link"
import { ShellPage } from "@/components/shell/shell-page"

export const SpacePlaceholder = () => (
  <ShellPage>
    <div className="text-[14px] font-medium text-[#5e6c81]">
      <Link href="/today" className="hover:text-primary">
        首页
      </Link>
      {" / 业务空间"}
    </div>
    <h1 className="mt-1 text-[28px] font-semibold tracking-tight">业务空间</h1>
    <p className="mt-1.5 text-[15px] text-muted-foreground">
      先接入项目，再查规则、版本和依据。
    </p>
    <div className="mt-8 rounded-[18px] border border-border bg-white px-6 py-10 text-center shadow-sm">
      <h2 className="text-[16px] font-semibold">业务空间尚未接入</h2>
      <p className="mt-2 text-[14px] text-muted-foreground">
        接入项目、全景图和规则问答会在下一阶段提供。现在可以先去聊需求或处理待判断。
      </p>
      <div className="mt-5 flex justify-center gap-2">
        <Link
          href="/needs?tab=pending"
          className="inline-flex h-9 items-center rounded-[10px] bg-primary px-4 text-[14px] font-medium text-primary-foreground"
        >
          查看待判断
        </Link>
        <Link
          href="/think"
          className="inline-flex h-9 items-center rounded-[10px] border border-border bg-white px-4 text-[14px]"
        >
          去聊需求
        </Link>
      </div>
    </div>
  </ShellPage>
)
```

Create `web/src/app/(shell)/space/page.tsx`:

```tsx
import { SpacePlaceholder } from "@/components/space/space-placeholder"

export default function SpacePage() {
  return <SpacePlaceholder />
}
```

Replace `web/src/app/(shell)/inbox/page.tsx`:

```tsx
import { redirect } from "next/navigation"

export default function InboxPage() {
  redirect("/needs?tab=pending")
}
```

Replace `web/src/app/(shell)/make/page.tsx`:

```tsx
import { redirect } from "next/navigation"

export default function MakePage() {
  redirect("/needs?tab=confirmed")
}
```

- [ ] **Step 2: Manual route check**

Run: `cd web && npm run dev`

- `http://localhost:3000/needs` 显示待判断页签选中
- `http://localhost:3000/needs?tab=confirmed` 显示已确认
- `http://localhost:3000/needs?tab=nope` 回落待判断
- `http://localhost:3000/inbox` 跳到 `/needs?tab=pending`
- `http://localhost:3000/make` 跳到 `/needs?tab=confirmed`
- `http://localhost:3000/make/d1` 仍打开需求工作区
- `http://localhost:3000/space` 显示占位

- [ ] **Step 3: Human Pass**

停下等人确认。用户要求提交时：

```bash
git add web/src/app/\(shell\)/needs/page.tsx web/src/components/needs/needs-view.tsx web/src/app/\(shell\)/space/page.tsx web/src/components/space/space-placeholder.tsx web/src/app/\(shell\)/inbox/page.tsx web/src/app/\(shell\)/make/page.tsx
git commit -m "$(cat <<'EOF'
feat(shell): add needs and space routes with legacy redirects

EOF
)"
```

---

### Task 3: 待判断 / 已确认能力、搜索与首页待办

**Files:**
- Modify: `web/src/components/inbox/inbox-view.tsx`
- Modify: `web/src/components/need-workspace/make-list.tsx`
- Modify: `web/src/components/needs/needs-view.tsx`
- Modify: `web/src/lib/mock/search.ts`
- Modify: `web/src/lib/mock/search.test.ts`
- Modify: `web/src/lib/mock/db.ts`
- Modify: `web/src/components/need-workspace/need-workspace.tsx`
- Modify: `web/src/components/need-workspace/deep-tabs.tsx`
- Modify: `web/src/components/need-workspace/api-need-workspace.tsx`
- Modify: `web/src/components/need-workspace/api-doc-tab.tsx`

**Interfaces:**
- Consumes: `NeedsView`、`parseNeedsTab`、现有 `InboxView` / `MakeList`
- Produces:
  - `InboxView({ embedded?: boolean })`
  - `MakeList({ embedded?: boolean })`
  - 搜索分组 `待判断`，href `/needs?tab=pending`
  - 全站「需求池 / 收集箱」列表链接改为 `/needs?tab=confirmed` 或 `/needs?tab=pending`

- [ ] **Step 1: Write the failing search test**

In `web/src/lib/mock/search.test.ts` add:

```ts
  it("indexes pending leads under 待判断", () => {
    const hits = buildSearchIndex()
    const pending = hits.find((hit) => hit.group === "待判断")
    expect(pending).toBeDefined()
    expect(pending?.href).toBe("/needs?tab=pending")
    expect(hits.some((hit) => hit.group === "收集箱")).toBe(false)
    expect(hits.some((hit) => hit.href === "/inbox")).toBe(false)
  })
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd web && npx vitest run src/lib/mock/search.test.ts`

Expected: FAIL because group is still `收集箱` and href is `/inbox`

- [ ] **Step 3: Implement search, inbox embed, make-list embed, needs-view wiring, copy/links**

In `web/src/lib/mock/search.ts` replace the inbox loop:

```ts
  mockDb.inbox.forEach((item) => {
    hits.push({
      group: "待判断",
      title: item.title,
      detail: item.tag,
      href: "/needs?tab=pending",
    })
  })
```

In `web/src/lib/mock/db.ts` update the first todo:

```ts
        title: "待判断线索待处理",
        href: "/needs?tab=pending",
```

Keep the rest of that todo object unchanged except those two fields. If the title currently includes a count, keep a count only if it is already computed; do not invent a new count formula. Current seed title is `"收集箱 7 条待打标"` — change to `"待判断线索待处理"` and href `"/needs?tab=pending"`.

Change `InboxView` signature and header:

```tsx
type InboxViewProps = {
  embedded?: boolean
}

export const InboxView = ({ embedded = false }: InboxViewProps) => {
```

When `embedded` is true, skip the breadcrumb + `需求收集箱` h1 block, but keep 重算 RICE / 录入 buttons in a compact row. Empty copy:

```tsx
            暂无待判断。录入一条线索，或等飞书同步。
```

Toast `已录入收件箱` → `已录入待判断`.

Wrap the outer `<ShellPage>` so embedded mode renders a fragment instead of ShellPage:

```tsx
  const body = (
    <>
      {/* existing inner content with header conditional */}
    </>
  )
  if (embedded) return body
  return <ShellPage>{body}</ShellPage>
```

Change `MakeList` similarly:

```tsx
type MakeListProps = {
  embedded?: boolean
}

export const MakeList = ({ embedded = false }: MakeListProps) => {
```

When embedded, omit breadcrumb and `需求池` h1; keep 显示归档 and 新建需求. Outer wrapper: embedded uses `<div>` without the extra page padding that NeedsView already provides; non-embedded path is unused after redirect but keep a simple wrapper.

Replace `web/src/components/needs/needs-view.tsx` list body:

```tsx
"use client"

import Link from "next/link"
import { InboxView } from "@/components/inbox/inbox-view"
import { MakeList } from "@/components/need-workspace/make-list"
import { ShellPage } from "@/components/shell/shell-page"
import { mockDb } from "@/lib/mock"
import { parseNeedsTab } from "@/lib/shell/nav"
import { cn } from "@/lib/utils"

type NeedsViewProps = {
  tab?: string
}

export const NeedsView = ({ tab }: NeedsViewProps) => {
  const current = parseNeedsTab(tab)
  const pendingCount = mockDb.inbox.length

  return (
    <ShellPage>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="text-[14px] font-medium text-[#5e6c81]">
            <Link href="/today" className="hover:text-primary">
              首页
            </Link>
            {" / 我的需求"}
          </div>
          <h1 className="mt-1 text-[28px] font-semibold tracking-tight">
            我的需求
          </h1>
          <p className="mt-1.5 text-[15px] text-muted-foreground">
            未确认的问题停在待判断。确认后才进入流水线。
          </p>
        </div>
      </div>
      <div className="mb-4 flex w-fit gap-1 rounded-[10px] bg-[#edf1f8] p-[3px]">
        <Link
          href="/needs?tab=pending"
          className={cn(
            "inline-flex h-8 items-center rounded-lg px-3 text-[13px] text-[#536079]",
            current === "pending" &&
              "bg-white font-semibold text-[#131e33] shadow-sm"
          )}
          aria-current={current === "pending" ? "page" : undefined}
        >
          待判断 {pendingCount}
        </Link>
        <Link
          href="/needs?tab=confirmed"
          className={cn(
            "inline-flex h-8 items-center rounded-lg px-3 text-[13px] text-[#536079]",
            current === "confirmed" &&
              "bg-white font-semibold text-[#131e33] shadow-sm"
          )}
          aria-current={current === "confirmed" ? "page" : undefined}
        >
          已确认
        </Link>
      </div>
      {current === "pending" ? <InboxView embedded /> : <MakeList embedded />}
    </ShellPage>
  )
}
```

Replace every list-level link (not `/make/${id}`):

| File | From | To |
|------|------|----|
| `need-workspace.tsx` | `href="/make"` 文案「需求池」 | `href="/needs?tab=confirmed"` 文案「我的需求」 |
| `deep-tabs.tsx` | `href="/make"` 文案「需求」 | `href="/needs?tab=confirmed"` 文案「我的需求」 |
| `api-need-workspace.tsx` | `href="/make"` 「回需求池」「需求池」 | `href="/needs?tab=confirmed"` 「回我的需求」「我的需求」 |
| `api-need-workspace.tsx` | `请回需求池重选` | `请回我的需求重选` |
| `api-doc-tab.tsx` | `href="/make"` 「需求池」 | `href="/needs?tab=confirmed"` 「我的需求」 |

Keep `/make/${need.id}` for workspace entry.

Command search placeholder can stay; grouping label comes from search index.

- [ ] **Step 4: Run tests**

Run: `cd web && npx vitest run src/lib/mock/search.test.ts src/lib/shell/nav.test.ts`

Expected: PASS

- [ ] **Step 5: Manual check**

- `/needs?tab=pending`：打标、重算 RICE、录入、去聊需求仍可用；侧栏角标随 inbox 长度
- `/needs?tab=confirmed`：列表可进 `/make/d1`；归档/删除仍可用
- ⌘K 搜一条 inbox 标题，分组为「待判断」
- 首页待办跳到待判断
- 需求工作区面包屑回到「我的需求」

- [ ] **Step 6: Human Pass**

---

### Task 4: 依据 / 进展占位页签

**Files:**
- Create: `web/src/lib/needs/deep-tab.ts`
- Create: `web/src/lib/needs/deep-tab.test.ts`
- Create: `web/src/components/need-workspace/need-tab-placeholder.tsx`
- Modify: `web/src/components/need-workspace/deep-tabs.tsx`
- Modify: `web/src/app/(shell)/make/[id]/page.tsx`
- Modify: `web/src/components/need-workspace/api-need-workspace.tsx`
- Modify: `web/src/components/need-workspace/need-workspace.tsx`（若 mock 工作区自己解析 tab，一并接上）

**Interfaces:**
- Consumes: 无新 API
- Produces:
  - `export type DeepTabKey = "decision" | "evidence" | "progress" | "ui" | "diagram" | "doc" | "pkg"`
  - `export const isDeepTab(value: string | undefined): value is DeepTabKey`
  - `NeedTabPlaceholder({ needId, title }: { needId: string; title: string })`

- [ ] **Step 1: Write the failing test**

Create `web/src/lib/needs/deep-tab.test.ts`:

```ts
import { describe, expect, it } from "vitest"
import { isDeepTab } from "./deep-tab"

describe("isDeepTab", () => {
  it("accepts existing and new tabs", () => {
    expect(isDeepTab("decision")).toBe(true)
    expect(isDeepTab("evidence")).toBe(true)
    expect(isDeepTab("progress")).toBe(true)
    expect(isDeepTab("pkg")).toBe(true)
  })

  it("rejects unknown tabs", () => {
    expect(isDeepTab(undefined)).toBe(false)
    expect(isDeepTab("chat")).toBe(false)
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd web && npx vitest run src/lib/needs/deep-tab.test.ts`

Expected: FAIL with `Cannot find module './deep-tab'`

- [ ] **Step 3: Implement helper, placeholder, and wire mock + API workspaces**

Create `web/src/lib/needs/deep-tab.ts`:

```ts
export type DeepTabKey =
  | "decision"
  | "evidence"
  | "progress"
  | "ui"
  | "diagram"
  | "doc"
  | "pkg"

const DEEP_TABS: DeepTabKey[] = [
  "decision",
  "evidence",
  "progress",
  "ui",
  "diagram",
  "doc",
  "pkg",
]

export const isDeepTab = (value: string | undefined): value is DeepTabKey =>
  Boolean(value && DEEP_TABS.includes(value as DeepTabKey))
```

Create `web/src/components/need-workspace/need-tab-placeholder.tsx`:

```tsx
import Link from "next/link"

type NeedTabPlaceholderProps = {
  needId: string
  title: string
}

export const NeedTabPlaceholder = ({
  needId,
  title,
}: NeedTabPlaceholderProps) => (
  <div className="space-y-3">
    <p className="text-foreground">{title}</p>
    <p>后续接入业务空间后在此展示</p>
    <Link
      href={`/make/${needId}`}
      className="inline-flex h-8 items-center rounded-[10px] border border-border px-3 text-[13px]"
    >
      回到会话
    </Link>
  </div>
)
```

In `deep-tabs.tsx`:

- Import `DeepTabKey` from `@/lib/needs/deep-tab` and re-export it so existing imports keep working: `export type { DeepTabKey } from "@/lib/needs/deep-tab"`
- Replace tabs array with:

```ts
  const tabs: { key: DeepTabKey; label: string; ok: boolean }[] = [
    { key: "decision", label: "结论", ok: Boolean(decision) },
    { key: "evidence", label: "依据", ok: false },
    { key: "progress", label: "进展", ok: false },
    { key: "ui", label: "UI 设计", ok: Boolean(need.ui) },
    { key: "diagram", label: "图", ok: state.protoReady },
    { key: "doc", label: "需求文档", ok: state.docReady },
    { key: "pkg", label: "交付包", ok: state.pkgReady },
  ]
```

- Render placeholder:

```tsx
          {tab === "evidence" ? (
            <NeedTabPlaceholder needId={need.id} title="依据" />
          ) : null}
          {tab === "progress" ? (
            <NeedTabPlaceholder needId={need.id} title="进展" />
          ) : null}
```

In `web/src/app/(shell)/make/[id]/page.tsx` replace local `isDeepTab` with:

```ts
import { DeepTabs } from "@/components/need-workspace/deep-tabs"
import { NeedWorkspace } from "@/components/need-workspace/need-workspace"
import { isDeepTab } from "@/lib/needs/deep-tab"
import { mockDb } from "@/lib/mock"
```

Keep the rest of the page: mock need + deep tab → `DeepTabs`.

In `api-need-workspace.tsx`, after the `if (tab === "doc")` block, add:

```tsx
  if (tab === "evidence" || tab === "progress") {
    return (
      <ShellPage>
        <div className="mb-4 text-[12px] text-muted-foreground">
          <Link href="/today">首页</Link>
          {" / "}
          <Link href="/needs?tab=confirmed">我的需求</Link>
          {" / "}
          <b className="text-foreground">{need.name}</b>
        </div>
        <NeedTabPlaceholder
          needId={need.id}
          title={tab === "evidence" ? "依据" : "进展"}
        />
      </ShellPage>
    )
  }
```

Import `NeedTabPlaceholder` and `ShellPage`. Do not invent evidence rows or a progress table.

If `NeedWorkspace` for mock needs currently ignores unknown tabs and always shows chat, `/make/d1?tab=evidence` is already handled by `make/[id]/page.tsx` via DeepTabs. No extra mock-chat change.

- [ ] **Step 4: Run tests**

Run: `cd web && npx vitest run src/lib/needs/deep-tab.test.ts`

Expected: PASS

- [ ] **Step 5: Manual check**

- `/make/d1?tab=evidence` 与 `?tab=progress` 显示占位和「回到会话」
- 原结论 / UI / 图 / 文档 / 交付包仍可打开
- 用一条 API 需求（若本地有）打开 `?tab=evidence`，不得静默回到会话

- [ ] **Step 6: Human Pass**

---

### Task 5: 其余页面换肤、仓库入口指针、回归与走查

**Files:**
- Modify: `web/src/components/today/greeting.tsx`
- Modify: `web/src/components/today/today-view.tsx`（仅当需要加大标题层级）
- Modify: `web/src/components/library/library-view.tsx`（页标题字号）
- Modify: `web/src/components/settings/settings-view.tsx`（副文案一句）
- Modify: `web/src/components/proto-canvas/canvas-workspace.tsx`（背景 `#f7f7f8` → 透明/background token）
- Modify: `web/src/components/share/share-view.tsx`（若有独立灰底）
- Modify: `README.md`
- Modify: `.cursorrules`
- Modify: `.gitignore` 注释行

**Interfaces:**
- Consumes: Task 1 令牌已全局生效；本 Task 只补页面级硬编码灰/旧字号
- Produces: 首页/知识库/设置/画布/分享与知行视觉一致；仓库指针改为 prototype-combined

- [ ] **Step 1: Replace leftover hardcoded chrome**

`greeting.tsx` title class:

```tsx
        <h1 className="text-[28px] font-semibold tracking-tight text-foreground">
```

Meta line use `text-muted-foreground` instead of `text-[#8f8f8f]`.

`library-view.tsx` h1:

```tsx
          <h1 className="mt-1 text-[28px] font-semibold tracking-tight">
```

`settings-view.tsx`：在现有页头副文案后增加一句（若无副文案则加在标题下）：

```tsx
          业务空间接入尚未接通。
```

`canvas-workspace.tsx` 根节点：

```tsx
    <div className="flex h-dvh flex-col overflow-hidden bg-background">
```

Grep `web/src` for `#f7f7f8`、`工作台`、`需求池`、`收集箱`、`PM AI`。工作区详情路径保持 `/make/:id`。设置里「需求池查询」可改为「需求查询（只读）」以免旧 IA 残留。`db.ts` 里 thread related「收集箱 · …」可改为「待判断 · …」。

- [ ] **Step 2: Update repo pointers**

`.cursorrules` 第 11 行改为：

```
交互以 `docs/prototype-combined/` 与现行规格为准；工程以现行设计规格与实现计划为准（勿按已废止的双栏 HTML 方案实现）。本轮壳层规格见 `docs/superpowers/specs/2026-12-25-zhixing-shell-ia-design.md`。业务空间真功能与 Open Design 替换见后续规格。
```

`README.md`：

- 「确认交互见」改为 `docs/prototype-combined/`
- 文档索引交互原型行改为 prototype-combined
- 规划目录原型路径改为 `docs/prototype-combined/`

`.gitignore` 注释：

```
# Local prototype drafts (canonical interaction: docs/prototype-combined/)
```

不要在本轮重写 `docs/需求设计.md` 全文。

- [ ] **Step 3: Run full frontend tests**

Run: `cd web && npm test`

Expected: all existing tests PASS, including nav / search / deep-tab

- [ ] **Step 4: Browser walkthrough**

With `npm run dev`:

1. `/today` 品牌知行，继续/待办/工具台仍在
2. 侧栏五项；无收集箱、无需求池
3. `/inbox`、`/make` 跳转正确
4. 待判断打标、去聊需求
5. 已确认进入 `/make/d1`
6. `/make/d1?tab=decision|evidence|progress|ui|diagram|doc|pkg`
7. `/think` 四模式入口仍在
8. `/library` 检索仍可用
9. `/design/d1` 画布可开（有原型的种子需求）
10. `/space` 占位
11. `/settings` 仍可切换分区

- [ ] **Step 5: Human Pass**

本轮结束。下一子项目（业务空间真功能、Open Design）需另开规格，不在本计划继续实现。

---

## Spec coverage

| Spec | Task |
|------|------|
| §2 侧栏五项、品牌、角标、`/make/:id` 高亮我的需求 | Task 1 |
| §2 `/needs` `/space`、`/inbox` `/make` redirect | Task 2 |
| §3 Aurora 令牌、232px 侧栏、1160px 内容区、取消浮层 | Task 1 |
| §4.1 首页保留区块、待办改待判断 | Task 3 + Task 5 |
| §4.2 聊需求能力保留、换肤 | Task 1 令牌 + Task 5 |
| §4.3 待判断/已确认复用收集箱与 MakeList | Task 3 |
| §4.4 业务空间占位 | Task 2 |
| §4.5 依据/进展占位、mock + API | Task 4 |
| §4.6 知识库/设置/分享/画布换肤 | Task 5 |
| §4.7 搜索待判断 | Task 3 |
| §5 README / `.cursorrules` / `.gitignore` | Task 5 |
| §8 测试与走查 | Task 1–5 |

## Type consistency

- `NeedsTab` / `parseNeedsTab`：Task 1 定义，Task 2–3 使用
- `DeepTabKey` / `isDeepTab`：Task 4 定义，`make/[id]/page.tsx` 与 `deep-tabs.tsx` 使用
- 待判断 href 一律 `/needs?tab=pending`；已确认列表 `/needs?tab=confirmed`
- 占位文案一律「后续接入业务空间后在此展示」
