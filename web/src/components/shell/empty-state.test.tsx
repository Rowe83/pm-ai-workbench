import React from "react"
import { describe, expect, it, vi } from "vitest"
import { renderToStaticMarkup } from "react-dom/server"
import { EmptyState } from "@/components/shell/empty-state"

vi.mock("next/link", () => ({
  default: ({
    children,
    href,
    ...props
  }: {
    children: React.ReactNode
    href: string
  }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}))

describe("EmptyState", () => {
  it("renders title, description, and test id", () => {
    const html = renderToStaticMarkup(
      <EmptyState title="还没有需求" description="从聊需求开始。" />
    )
    expect(html).toContain('data-testid="empty-state"')
    expect(html).toContain("还没有需求")
    expect(html).toContain("从聊需求开始。")
  })

  it("renders link action with href and aria-label", () => {
    const html = renderToStaticMarkup(
      <EmptyState
        title="空"
        description="说明"
        actionLabel="去聊需求"
        actionHref="/think"
      />
    )
    expect(html).toContain('href="/think"')
    expect(html).toContain('aria-label="去聊需求"')
    expect(html).toContain("去聊需求")
  })
})