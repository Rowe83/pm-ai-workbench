import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import type { NeedRow } from "@/lib/studio/generated"
import { StudioNeeds } from "@/components/studio/tracking"

const row = (extra: Partial<NeedRow> = {}): NeedRow => ({
  needId: "n_1",
  name: "会员定级规则调整",
  bizCode: "DEMO_MEMBER",
  bizName: "会员系统",
  ownerName: "夏江",
  stage: "review",
  stageSource: "review:R1",
  updatedAt: "2026-12-30T02:05:00Z",
  hasNewDraft: false,
  ...extra,
})

const render = (props: Parameters<typeof StudioNeeds>[0] = {}) =>
  renderToStaticMarkup(<StudioNeeds {...props} />)

describe("StudioNeeds", () => {
  it("renders tracked rows with tabs, search and no drafts", () => {
    const html = render({
      page: {
        items: [
          row(),
          row({
            needId: "n_2",
            name: "积分兑换流程优化",
            bizName: "积分商城",
            ownerName: "李欣",
            stage: "developing",
            stageSource: "gitlab:issue-1",
            hasNewDraft: true,
          }),
          row({
            needId: "n_unknown",
            name: "客户标签同步",
            stage: "unknown",
            stageSource: "",
          }),
          row({
            needId: "n_draft",
            name: "未提交的草稿需求",
            stage: "draft",
            stageSource: "draft:local",
          }),
        ],
        nextCursor: null,
      },
      initialQuery: { q: "会员" },
      timeZone: "Asia/Shanghai",
    })
    expect(html).toContain('data-testid="studio-needs"')
    expect(html).toContain("我的需求")
    for (const label of ["全部", "草稿", "待评审", "研发中", "测试中", "已上线"]) {
      expect(html).toContain(label)
    }
    expect(html).toContain('role="tab"')
    expect(html).toMatch(/aria-selected="true"[^>]*>全部</)
    expect(html).toContain('type="search"')
    expect(html).toContain('aria-label="搜索需求"')
    expect(html).toContain('value="会员"')
    expect(html).toContain("会员定级规则调整")
    expect(html).toContain("积分兑换流程优化")
    expect(html).toContain("会员系统")
    expect(html).toContain("待评审")
    expect(html).toContain("研发中")
    expect(html).toContain("未同步")
    expect(html).toContain("有新草稿")
    expect(html).toContain("10:05")
    expect(html).not.toContain("未提交的草稿需求")
    expect(html).not.toContain("蓝湖")
    expect(html).not.toContain("GitLab")
    expect(html.match(/data-testid="need-row"/g)?.length).toBe(3)
  })

  it("keeps essential columns visible on narrow screens", () => {
    const html = render({ page: { items: [row()] } })
    expect(html).toContain("需求名称")
    expect(html).toContain("当前阶段")
    expect(html).toContain("所属系统")
    expect(html).toContain("负责人")
    expect(html).toContain("最近更新")
    expect(html.match(/hidden md:table-cell/g)?.length).toBeGreaterThanOrEqual(4)
    expect(html).toContain("打开需求：会员定级规则调整")
  })

  it("shows legacy pending entry only when a callback is provided", () => {
    const withPending = render({
      page: { items: [] },
      onOpenPending: () => undefined,
    })
    expect(withPending).toContain("待判断")
    const withoutPending = render({ page: { items: [] } })
    expect(withoutPending).not.toContain("待判断")
  })

  it("shows only drafts when the drafts tab is active", () => {
    const html = render({
      page: {
        items: [
          row(),
          row({
            needId: "n_draft",
            name: "尚未提交的草稿",
            stage: "draft",
            stageSource: "draft:local",
          }),
        ],
      },
      initialQuery: { scope: "drafts" },
    })
    expect(html).toMatch(/aria-selected="true"[^>]*>草稿</)
    expect(html).toContain("尚未提交的草稿")
    expect(html).not.toContain("会员定级规则调整")
  })

  it("renders empty, loading and error states without fake rows", () => {
    const empty = render({ page: { items: [] } })
    expect(empty).toContain("没有符合条件的需求")
    expect(empty).not.toContain("加载更多")
    expect(empty).not.toContain("加载中")

    const loading = render({ page: null, loading: true })
    expect(loading).toContain("加载中…")
    expect(loading).not.toContain("没有符合条件的需求")

    const error = render({
      page: null,
      error: { code: "INTERNAL", message: "需求列表加载失败" },
      onRetry: () => undefined,
    })
    expect(error).toContain('role="alert"')
    expect(error).toContain("需求列表加载失败")
    expect(error).toContain("重试")
  })

  it("renders load more only when a next cursor exists", () => {
    const html = render({
      page: { items: [row()], nextCursor: "cursor-2" },
      onLoadMore: () => undefined,
    })
    expect(html).toContain("加载更多")
    const noCursor = render({ page: { items: [row()], nextCursor: null } })
    expect(noCursor).not.toContain("加载更多")
  })
})
