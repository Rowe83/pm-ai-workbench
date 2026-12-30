import { describe, expect, it } from "vitest"
import type {
  ArtifactRef,
  ExternalLink,
  History,
  NeedDetail,
  NeedRow,
} from "@/lib/studio/generated"
import {
  NEEDS_TABS,
  applyTab,
  buildNeedsListParams,
  defaultSelectedRef,
  draftNoticeText,
  formatResumeError,
  formatUpdatedAt,
  historyActionLabel,
  isHistoryLocated,
  isLinkSafeUrl,
  linkTypeLabel,
  needsQueryForInitial,
  normalizeNeedsQuery,
  parseNeedsSearch,
  progressSteps,
  resolveAnchorId,
  resolveHistoryRefs,
  resumeAvailability,
  runContinueDiscussion,
  selectReaderRefs,
  serializeNeedsSearch,
  stageLabel,
  tabForNeedsQuery,
  visibleLinks,
  filterRowsForScope,
} from "@/components/studio/tracking/tracking-logic"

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

const row = (extra: Partial<NeedRow> = {}): NeedRow => ({
  needId: "n_1",
  name: "会员定级规则调整",
  bizCode: "DEMO_MEMBER",
  bizName: "会员系统",
  ownerName: "夏江",
  stage: "review",
  stageSource: "review:R1",
  updatedAt: "2026-12-30T02:00:00Z",
  hasNewDraft: false,
  ...extra,
})

const detail = (extra: Partial<NeedDetail> = {}): NeedDetail => ({
  ...row(),
  revision: 3,
  overview: "概述",
  rules: ["规则一"],
  pending: [],
  blockers: [],
  nextAction: "等待评审",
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

describe("needs filters and URL state", () => {
  it("defines tabs in prototype order with drafts separate", () => {
    expect(NEEDS_TABS.map((tab) => tab.label)).toEqual([
      "全部",
      "草稿",
      "待评审",
      "研发中",
      "测试中",
      "已上线",
    ])
  })

  it("defaults to tracked scope without drafts or stage", () => {
    const query = normalizeNeedsQuery()
    expect(query).toEqual({
      scope: "tracked",
      stage: null,
      q: "",
      bizCode: null,
      cursor: null,
    })
    expect(tabForNeedsQuery(query)).toBe("all")
  })

  it("maps drafts tab to drafts scope and never sends stage for drafts", () => {
    const query = applyTab(normalizeNeedsQuery(), "drafts")
    expect(query.scope).toBe("drafts")
    expect(query.stage).toBeNull()
    expect(tabForNeedsQuery(query)).toBe("drafts")
    expect(buildNeedsListParams(query)).toEqual({
      scope: "drafts",
      q: undefined,
      bizCode: undefined,
      cursor: undefined,
    })
  })

  it("maps stage tabs to tracked scope and resets cursor", () => {
    const withCursor = normalizeNeedsQuery({ cursor: "abc", q: "会员" })
    const query = applyTab(withCursor, "developing")
    expect(query).toEqual({
      scope: "tracked",
      stage: "developing",
      q: "会员",
      bizCode: null,
      cursor: null,
    })
    expect(tabForNeedsQuery(query)).toBe("developing")
    expect(buildNeedsListParams(query)).toEqual({
      scope: "tracked",
      stage: "developing",
      q: "会员",
      bizCode: undefined,
      cursor: undefined,
    })
  })

  it("parses and serializes URL search state", () => {
    const parsed = parseNeedsSearch(
      "?scope=drafts&q=%E4%BC%9A%E5%91%98&cursor=next-1"
    )
    expect(parsed).toEqual({
      scope: "drafts",
      stage: null,
      q: "会员",
      bizCode: null,
      cursor: "next-1",
    })
    expect(serializeNeedsSearch(parsed)).toContain("scope=drafts")
    expect(serializeNeedsSearch(parsed)).toContain(
      "q=%E4%BC%9A%E5%91%98"
    )
    expect(serializeNeedsSearch(parsed)).toContain("cursor=next-1")
    expect(parseNeedsSearch("")).toEqual(normalizeNeedsQuery())
    expect(serializeNeedsSearch(normalizeNeedsQuery())).toBe("")
    expect(
      parseNeedsSearch("?stage=released&biz=DEMO_MEMBER&q=%20%20")
    ).toEqual({
      scope: "tracked",
      stage: "released",
      q: "",
      bizCode: "DEMO_MEMBER",
      cursor: null,
    })
    expect(parseNeedsSearch("?stage=draft")).toEqual(normalizeNeedsQuery())
    expect(
      needsQueryForInitial({ stage: "testing", q: "会员" })
    ).toEqual({
      scope: "tracked",
      stage: "testing",
      q: "会员",
      bizCode: null,
      cursor: null,
    })
  })
})

describe("stage labels and progress", () => {
  it("shows unknown when stage has no source evidence", () => {
    expect(stageLabel("review", "review:R1")).toBe("待评审")
    expect(stageLabel("developing", "gitlab:issue-1")).toBe("研发中")
    expect(stageLabel("unknown", "review:R1")).toBe("未同步")
    expect(stageLabel("developing", "")).toBe("未同步")
    expect(stageLabel("released", null)).toBe("未同步")
  })

  it("builds stage progress without faking unknown progress", () => {
    const steps = progressSteps("testing", "gitlab:test-1")
    expect(steps.map((step) => step.label)).toEqual([
      "草稿",
      "待评审",
      "研发中",
      "测试中",
      "已上线",
    ])
    expect(steps.map((step) => step.done)).toEqual([
      true,
      true,
      true,
      true,
      false,
    ])
    const unknown = progressSteps("unknown", "")
    expect(unknown.map((step) => step.done)).toEqual([
      false,
      false,
      false,
      false,
      false,
    ])
  })

  it("formats timestamps in the requested timezone", () => {
    const formatted = formatUpdatedAt("2026-12-30T02:05:00Z", "Asia/Shanghai")
    expect(formatted).toContain("2026")
    expect(formatted).toContain("10:05")
    expect(formatUpdatedAt("not-a-date")).toBe("")
  })
})

describe("detail review baseline and reader refs", () => {
  it("uses only review refs when a review exists, never newer drafts", () => {
    const refs = selectReaderRefs(detail())
    expect(refs.map((ref) => ref.artifactId)).toEqual([
      protoR1.artifactId,
      docR1.artifactId,
    ])
    expect(refs.some((ref) => ref.artifactId === protoDraft.artifactId)).toBe(false)
  })

  it("uses visible display refs when no review exists", () => {
    const refs = selectReaderRefs(
      detail({ review: null, displayRefs: [docDraft, protoDraft] })
    )
    expect(refs.map((ref) => ref.artifactId)).toEqual([
      protoDraft.artifactId,
      docDraft.artifactId,
    ])
  })

  it("never falls back to heads when review ids are missing from display refs", () => {
    const refs = selectReaderRefs(
      detail({ displayRefs: [protoDraft, docDraft] })
    )
    expect(refs).toEqual([])
  })

  it("selects initial artifact location only when authorized", () => {
    const refs = selectReaderRefs(detail())
    expect(defaultSelectedRef(refs, { artifactId: docR1.artifactId })).toBe(docR1)
    expect(
      defaultSelectedRef(refs, { artifactId: protoDraft.artifactId })
    ).toBeNull()
    expect(defaultSelectedRef(refs, null)).toBeNull()
  })

  it("reports newer draft notice with review baseline", () => {
    expect(draftNoticeText(detail({ hasNewDraft: true }))).toBe(
      "有新版草稿，以下保留评审时的内容。"
    )
    expect(draftNoticeText(detail({ hasNewDraft: true, review: null }))).toBe(
      "有新版草稿，当前展示草稿内容。"
    )
    expect(draftNoticeText(detail({ hasNewDraft: false }))).toBeNull()
  })
})

describe("links and timeline", () => {
  it("filters out unsafe or empty external links", () => {
    const links: ExternalLink[] = [
      {
        type: "gitlab",
        title: "GitLab Issue",
        url: "https://gitlab.example.invalid/i/1",
        source: "gitlab",
        syncedAt: "2026-12-30T02:00:00Z",
      },
      {
        type: "lanhu",
        title: "蓝湖稿",
        url: "javascript:alert(1)",
        source: "lanhu",
      },
      { type: "prototype", title: "  ", url: "https://x.invalid", source: "x" },
    ]
    expect(isLinkSafeUrl("https://gitlab.example.invalid/i/1")).toBe(true)
    expect(isLinkSafeUrl("javascript:alert(1)")).toBe(false)
    expect(isLinkSafeUrl("data:text/html,x")).toBe(false)
    expect(visibleLinks(links).map((link) => link.title)).toEqual([
      "GitLab Issue",
    ])
    expect(visibleLinks(undefined)).toEqual([])
    expect(linkTypeLabel("gitlab")).toBe("GitLab")
    expect(linkTypeLabel("lanhu")).toBe("蓝湖")
    expect(linkTypeLabel("prototype")).toBe("原型")
    expect(linkTypeLabel("document")).toBe("文档")
  })

  it("locates history source only with exact thread and message ids", () => {
    const refs = selectReaderRefs(detail())
    expect(
      resolveHistoryRefs(history({ afterRefs: [protoR1.artifactId, "missing-id"] }), refs)
    ).toEqual([
      { id: protoR1.artifactId, label: "交互原型 V1" },
      { id: "missing-id", label: "关联版本已不可用" },
    ])
    expect(
      isHistoryLocated(history(), {
        threadId: "cdce21e1-6add-4cf8-bdac-d94b7a04177e",
        messageId: "51da55a8-8b49-41fa-ac75-1cc32c234450",
      })
    ).toBe(true)
    expect(
      isHistoryLocated(history({ messageId: null }), {
        threadId: "cdce21e1-6add-4cf8-bdac-d94b7a04177e",
        messageId: "51da55a8-8b49-41fa-ac75-1cc32c234450",
      })
    ).toBe(false)
    expect(historyActionLabel("review_confirmed")).toBe("确认评审")
    expect(historyActionLabel("custom_action")).toBe("custom_action")
  })
})

describe("detail anchors and resume", () => {
  it("maps legacy anchors to section ids", () => {
    expect(resolveAnchorId("decision")).toBe("overview")
    expect(resolveAnchorId("evidence")).toBe("artifacts")
    expect(resolveAnchorId("progress")).toBe("timeline")
    expect(resolveAnchorId("ui")).toBe("artifacts")
    expect(resolveAnchorId("doc")).toBe("artifacts")
    expect(resolveAnchorId("rules")).toBe("rules")
    expect(resolveAnchorId("unknown")).toBeNull()
    expect(resolveAnchorId(null)).toBeNull()
  })

  it("explains when continue discussion is unavailable", () => {
    expect(resumeAvailability(detail())).toEqual({ allowed: true, reason: null })
    expect(resumeAvailability(detail({ resumeAllowed: false }))).toEqual({
      allowed: false,
      reason: "没有可访问的历史会话或讨论权限，暂时无法继续讨论。",
    })
    expect(
      formatResumeError({ code: "ACTION_DENIED", message: "无权访问" })
    ).toBe("无权访问")
    expect(formatResumeError(new Error("网络错误"))).toBe("网络错误")
    expect(formatResumeError(null)).toBe("继续讨论失败，请稍后重试。")
  })

  it("routes resume result to host navigation and reports failures", async () => {
    const locations: unknown[] = []
    const result = await runContinueDiscussion({
      needId: "n_1",
      onContinueDiscussion: async () => ({
        threadId: "cdce21e1-6add-4cf8-bdac-d94b7a04177e",
        messageId: "51da55a8-8b49-41fa-ac75-1cc32c234450",
        artifactId: null,
      }),
      onOpenConversation: (location) => locations.push(location),
    })
    expect(result).toEqual({ ok: true })
    expect(locations).toEqual([
      {
        threadId: "cdce21e1-6add-4cf8-bdac-d94b7a04177e",
        messageId: "51da55a8-8b49-41fa-ac75-1cc32c234450",
        artifactId: null,
      },
    ])
    const failed = await runContinueDiscussion({
      needId: "n_1",
      onContinueDiscussion: async () => {
        throw { code: "ACTION_DENIED", message: "无权访问" }
      },
    })
    expect(failed).toEqual({ ok: false, message: "无权访问" })
  })

  it("filters out draft rows from tracked scope as a UI safeguard", () => {
    const rows = [
      row({ needId: "n_draft", stage: "draft" }),
      row({ needId: "n_review", stage: "review" }),
    ]
    expect(filterRowsForScope(rows, "tracked").map((r) => r.needId)).toEqual([
      "n_review",
    ])
    expect(filterRowsForScope(rows, "drafts").map((r) => r.needId)).toEqual([
      "n_draft",
    ])
  })
})
