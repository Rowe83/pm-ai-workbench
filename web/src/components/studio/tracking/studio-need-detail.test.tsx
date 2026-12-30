import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import type {
  ArtifactRef,
  History,
  NeedDetail,
} from "@/lib/studio/generated"
import { StudioNeedDetail } from "@/components/studio/tracking"
import type { ReaderArtifactsSlot } from "@/components/studio/tracking"

const baseRef = {
  needId: "n_1",
  snapshotId: "00000000-0000-4000-8000-000000000001",
  origin: "generated" as const,
  createdAt: "2026-12-30T02:00:00Z",
  createdBy: "alice",
}

const protoR1: ArtifactRef = {
  ...baseRef,
  artifactId: "aaaaaaaa-0000-4000-8000-000000000001",
  kind: "prototype",
  version: 1,
}

const protoDraft: ArtifactRef = {
  ...baseRef,
  artifactId: "aaaaaaaa-0000-4000-8000-000000000002",
  kind: "prototype",
  version: 2,
}

const docR1: ArtifactRef = {
  ...baseRef,
  artifactId: "bbbbbbbb-0000-4000-8000-000000000001",
  kind: "document",
  version: 1,
}

const docDraft: ArtifactRef = {
  ...baseRef,
  artifactId: "bbbbbbbb-0000-4000-8000-000000000002",
  kind: "document",
  version: 2,
}

const detail = (extra: Partial<NeedDetail> = {}): NeedDetail => ({
  needId: "n_1",
  name: "会员定级规则调整",
  bizCode: "DEMO_MEMBER",
  bizName: "会员系统",
  ownerName: "夏江",
  stage: "review",
  stageSource: "review:R1",
  updatedAt: "2026-12-30T02:05:00Z",
  hasNewDraft: false,
  revision: 3,
  overview: "新增客户按净资产定级。",
  rules: ["存量客户沿用原定级规则。", "新增客户按净资产定级。"],
  pending: [],
  blockers: [],
  nextAction: "补充负净资产规则",
  heads: { prototype: protoDraft, document: docDraft },
  review: {
    reviewId: "cccccccc-0000-4000-8000-000000000001",
    number: 1,
    snapshotId: "00000000-0000-4000-8000-000000000002",
    protoId: protoR1.artifactId,
    docId: docR1.artifactId,
    confirmedBy: "alice",
    confirmedAt: "2026-12-30T02:00:00Z",
  },
  displayRefs: [protoDraft, docDraft, protoR1, docR1],
  links: [],
  history: [],
  resumeAllowed: true,
  ...extra,
})

const history = (extra: Partial<History> = {}): History => ({
  id: "dddddddd-0000-4000-8000-000000000001",
  recordedAt: "2026-12-30T02:00:00Z",
  actor: "alice",
  action: "review_confirmed",
  reason: "确认评审",
  beforeRefs: [],
  afterRefs: [protoR1.artifactId],
  threadId: "cdce21e1-6add-4cf8-bdac-d94b7a04177e",
  messageId: "51da55a8-8b49-41fa-ac75-1cc32c234450",
  ...extra,
})

const render = (props: Parameters<typeof StudioNeedDetail>[0]) =>
  renderToStaticMarkup(<StudioNeedDetail {...props} />)

describe("StudioNeedDetail sections and review baseline", () => {
  it("renders review baseline refs ahead of newer drafts and no inputs", () => {
    const html = render({
      needId: "n_1",
      detail: detail({ hasNewDraft: true, history: [history()] }),
      timeZone: "Asia/Shanghai",
    })
    expect(html).toContain('data-testid="studio-need-detail"')
    expect(html).toContain("会员定级规则调整")
    expect(html).toContain("待评审")
    expect(html).toContain("会员系统")
    expect(html).toContain("夏江")
    expect(html).toContain("新增客户按净资产定级。")
    expect(html).toContain("存量客户沿用原定级规则。")
    expect(html).toContain("补充负净资产规则")
    expect(html).toContain('data-testid="new-draft-notice"')
    expect(html).toContain("有新版草稿，以下保留评审时的内容。")
    expect(html).toContain('data-testid="review-baseline"')
    expect(html).toContain("评审版本 R1")
    expect(html).toContain('id="overview"')
    expect(html).toContain('id="rules"')
    expect(html).toContain('id="artifacts"')
    expect(html).toContain('id="timeline"')
    expect(html).toContain("查看交互原型 V1")
    expect(html).toContain("查看需求规格说明书 V1")
    expect(html).not.toContain("交互原型 V2")
    expect(html).not.toContain("需求规格说明书 V2")
    expect(html).not.toContain("<input")
    expect(html).not.toContain("<textarea")
    expect(html).not.toContain("<select")
  })

  it("renders pending, blockers and next action sections", () => {
    const html = render({
      needId: "n_1",
      detail: detail({
        pending: ["负净资产处理方式待确认"],
        blockers: ["缺少权限范围确认"],
        nextAction: "补充边界规则",
      }),
    })
    expect(html).toContain('data-testid="need-pending"')
    expect(html).toContain("负净资产处理方式待确认")
    expect(html).toContain('data-testid="need-blockers"')
    expect(html).toContain("缺少权限范围确认")
    expect(html).toContain('data-testid="need-next-action"')
    expect(html).toContain("补充边界规则")
  })

  it("shows newer draft content when no review baseline exists", () => {
    const html = render({
      needId: "n_1",
      detail: detail({
        review: null,
        hasNewDraft: true,
        displayRefs: [protoDraft, docDraft],
      }),
    })
    expect(html).toContain("有新版草稿，当前展示草稿内容。")
    expect(html).toContain("查看交互原型 V2")
    expect(html).toContain("查看需求规格说明书 V2")
    expect(html).not.toContain("交互原型 V1")
    expect(html).not.toContain('data-testid="review-baseline"')
  })

  it("shows unknown stage without faking progress", () => {
    const html = render({
      needId: "n_1",
      detail: detail({ stage: "unknown", stageSource: "" }),
    })
    expect(html).toContain("未同步")
    expect(html).toContain("进度未同步")
    expect(html).not.toContain('data-done="true"')
    expect(html).not.toContain('data-testid="new-draft-notice"')
  })

  it("renders back button only when callback exists", () => {
    const withBack = render({
      needId: "n_1",
      detail: detail(),
      onBack: () => undefined,
    })
    expect(withBack).toContain('aria-label="返回我的需求"')
    const withoutBack = render({ needId: "n_1", detail: detail() })
    expect(withoutBack).not.toContain('aria-label="返回我的需求"')
  })
})

describe("StudioNeedDetail timeline and links", () => {
  it("highlights located history and only shows source buttons with exact ids", () => {
    const located = history()
    const noMessage = history({
      id: "dddddddd-0000-4000-8000-000000000002",
      action: "custom_action",
      reason: "人工调整",
      messageId: null,
      afterRefs: [protoR1.artifactId, "missing-artifact"],
    })
    const html = render({
      needId: "n_1",
      detail: detail({ history: [located, noMessage] }),
      initialLocation: {
        threadId: located.threadId,
        messageId: located.messageId,
      },
      onLocateSource: () => undefined,
    })
    expect(html).toContain('data-testid="history-item"')
    expect(html.match(/data-located="true"/g)?.length).toBe(1)
    expect(html).toContain("确认评审")
    expect(html).toContain("人工调整")
    expect(html).toContain("custom_action")
    expect(html).toContain("交互原型 V1")
    expect(html).toContain("关联版本已不可用")
    expect(html.match(/>原对话<\/button>/g)?.length).toBe(1)
  })

  it("renders only safe server links and no empty links section", () => {
    const noLinks = render({ needId: "n_1", detail: detail({ links: [] }) })
    expect(noLinks).not.toContain("相关链接")
    const withLinks = render({
      needId: "n_1",
      detail: detail({
        links: [
          {
            type: "gitlab",
            title: "GitLab Issue #128",
            url: "https://gitlab.example.invalid/i/128",
            source: "gitlab",
          },
          {
            type: "lanhu",
            title: "不安全链接",
            url: "javascript:alert(1)",
            source: "lanhu",
          },
        ],
      }),
    })
    expect(withLinks).toContain('id="links"')
    expect(withLinks).toContain("相关链接")
    expect(withLinks).toContain("GitLab Issue #128")
    expect(withLinks).toContain("https://gitlab.example.invalid/i/128")
    expect(withLinks).toContain('target="_blank"')
    expect(withLinks).toContain('rel="noopener noreferrer"')
    expect(withLinks).toContain("GitLab")
    expect(withLinks).not.toContain("不安全链接")
    expect(withLinks).not.toContain("javascript:")
  })
})

describe("StudioNeedDetail resume and reader slot", () => {
  it("disables continue discussion when resume is not allowed", () => {
    const blocked = render({
      needId: "n_1",
      detail: detail({ resumeAllowed: false }),
    })
    expect(blocked).toContain("继续讨论")
    expect(blocked).toMatch(/<button[^>]*disabled=""[^>]*>[\s\S]*?继续讨论/)
    expect(blocked).toContain("没有可访问的历史会话或讨论权限，暂时无法继续讨论。")
    const allowed = render({
      needId: "n_1",
      detail: detail({ resumeAllowed: true }),
    })
    expect(allowed).not.toContain("没有可访问的历史会话或讨论权限")
    expect(allowed).not.toMatch(/<button[^>]*disabled=""[^>]*>[\s\S]*?继续讨论/)
  })

  it("passes reader-only visible refs to the artifact slot", () => {
    const slots: ReaderArtifactsSlot[] = []
    const html = render({
      needId: "n_1",
      detail: detail(),
      initialLocation: {
        threadId: "t_1",
        messageId: "m_1",
        artifactId: docR1.artifactId,
      },
      renderArtifacts: (slot) => {
        slots.push(slot)
        return (
          <div
            data-testid="reader-slot"
            data-mode={slot.mode}
            data-selected={slot.selectedRef.artifactId}
          />
        )
      },
    })
    expect(html).toContain('data-testid="reader-slot"')
    expect(html).toContain('data-mode="reader"')
    expect(html).toContain(`data-selected="${docR1.artifactId}"`)
    expect(slots).toHaveLength(1)
    expect(slots[0].needId).toBe("n_1")
    expect(slots[0].visibleRefs.map((ref) => ref.artifactId)).toEqual([
      protoR1.artifactId,
      docR1.artifactId,
    ])
    expect(slots[0].selectedRef.artifactId).toBe(docR1.artifactId)
    expect(typeof slots[0].onSelect).toBe("function")
    expect(typeof slots[0].onClose).toBe("function")
  })

  it("refuses to open reader slot for a draft artifact location", () => {
    const html = render({
      needId: "n_1",
      detail: detail(),
      initialLocation: { artifactId: protoDraft.artifactId },
      renderArtifacts: () => <div data-testid="reader-slot" />,
    })
    expect(html).not.toContain('data-testid="reader-slot"')
  })

  it("maps legacy anchors for scroll targeting", () => {
    const html = render({
      needId: "n_1",
      detail: detail(),
      initialLocation: { anchor: "evidence" },
    })
    expect(html).toContain('data-anchor="artifacts"')
  })
})

describe("StudioNeedDetail async states", () => {
  it("renders loading, error with retry and unavailable states", () => {
    const loading = render({ needId: "n_1", detail: null, loading: true })
    expect(loading).toContain("加载中…")
    const error = render({
      needId: "n_1",
      detail: null,
      error: { code: "NOT_FOUND", message: "需求不存在" },
      onRetry: () => undefined,
    })
    expect(error).toContain('role="alert"')
    expect(error).toContain("需求不存在")
    expect(error).toContain("重试")
    const unavailable = render({ needId: "n_1" })
    expect(unavailable).toContain("暂无需求详情")
    expect(unavailable).not.toContain("会员定级规则调整")
  })
})
