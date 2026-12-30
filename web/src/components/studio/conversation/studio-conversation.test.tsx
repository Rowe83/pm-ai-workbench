import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"
import type {
  ArtifactRef,
  JobView,
  Message,
  ThreadView,
} from "@/lib/studio/generated"
import type { ConversationArtifactsSlot } from "@/components/studio/conversation/types"
import { StudioConversation } from "@/components/studio/conversation"

const threadId = "cdce21e1-6add-4cf8-bdac-d94b7a04177e"

const baseRef = {
  needId: "n_1",
  snapshotId: "00000000-0000-4000-8000-000000000001",
  origin: "od" as const,
  createdAt: "2026-12-30T02:00:00Z",
  createdBy: "alice",
}

const protoV1: ArtifactRef = {
  ...baseRef,
  artifactId: "aaaaaaaa-0000-4000-8000-000000000001",
  kind: "prototype",
  version: 1,
}

const docV1: ArtifactRef = {
  ...baseRef,
  artifactId: "bbbbbbbb-0000-4000-8000-000000000001",
  kind: "document",
  version: 1,
  createdAt: "2026-12-30T04:00:00Z",
}

const message = (extra: Partial<Message> = {}): Message => ({
  id: "11111111-0000-4000-8000-000000000001",
  role: "user",
  content: "会员定级想从总资产改成净资产，帮我分析一下影响。",
  createdAt: "2026-12-30T02:00:00Z",
  ...extra,
})

const thread = (extra: Partial<ThreadView> = {}): ThreadView => ({
  threadId,
  title: "会员定级讨论",
  revision: 2,
  messages: [
    message(),
    message({
      id: "22222222-0000-4000-8000-000000000001",
      role: "assistant",
      content:
        "改用净资产后，负债会影响会员等级。建议先核对取值时点，再检查定级、权益发放和客户通知。",
      artifactRefs: [protoV1, docV1],
    }),
  ],
  ...extra,
})

const job = (extra: Partial<JobView> = {}): JobView => ({
  jobId: "65717d46-3b07-4c99-810d-3da4935da61d",
  threadId,
  messageId: "33333333-0000-4000-8000-000000000001",
  needId: "n_1",
  attempt: 1,
  status: "running",
  latestSeq: 3,
  revision: 2,
  steps: [{ stepId: "p1", kind: "prototype", status: "running", attempt: 1 }],
  ...extra,
})

const render = (props: Parameters<typeof StudioConversation>[0]) =>
  renderToStaticMarkup(<StudioConversation {...props} />)

const disabledButton = (label: string) =>
  new RegExp(`<button[^>]*disabled=""[^>]*>(?:(?!<button).)*?${label}`, "s")

const singleTextarea = (html: string): number =>
  html.match(/<textarea/g)?.length ?? 0

describe("StudioConversation landing state", () => {
  it("renders the hero, one composer and fill-only suggestions", () => {
    const html = render({
      threadId: "draft-thread-1",
      thread: null,
      suggestions: ["帮我分析一个业务规则调整的影响。"],
      bizLines: [{ code: "DEMO_MEMBER", name: "会员系统" }],
    })
    expect(html).toContain('data-testid="studio-conversation"')
    expect(html).toContain('data-testid="conversation-landing"')
    expect(html).toContain("今天想解决什么问题？")
    expect(html).toContain('aria-label="聊需求"')
    expect(html).toContain("说说你的想法…")
    expect(singleTextarea(html)).toBe(1)
    expect(html).toContain('data-testid="conversation-suggestion"')
    expect(html).toContain("帮我分析一个业务规则调整的影响。")
    expect(html).toContain('aria-label="发送"')
    expect(html).toContain('aria-label="业务空间"')
    expect(html).toContain("会员系统")
    expect(html).not.toContain("聊需求工作区")
  })

  it("has no picked selection, conversion buttons or second input", () => {
    const html = render({ threadId, thread: thread() })
    expect(singleTextarea(html)).toBe(1)
    expect(html).not.toContain("转化")
    expect(html).not.toContain("选点")
    expect(html).not.toContain("纳入需求")
    expect(html).not.toContain("生成需求")
  })
})

describe("StudioConversation thread state", () => {
  it("renders the message feed with bubbles, answers, refs and citations", () => {
    const html = render({
      threadId,
      thread: thread(),
      suggestions: ["继续追问存量客户的边界。"],
    })
    expect(html).toContain('data-testid="conversation-feed"')
    expect(html).toContain(
      "会员定级想从总资产改成净资产，帮我分析一下影响。"
    )
    expect(html).toContain("知行")
    expect(html).toContain("负债会影响会员等级")
    expect(html).toContain("交互原型 V1")
    expect(html).toContain("需求规格说明书 V1")
    expect(html).toContain("继续描述你的想法…")
    expect(html).toContain("继续追问存量客户的边界。")
    expect(singleTextarea(html)).toBe(1)
  })

  it("marks the located message from the initial view", () => {
    const html = render({
      threadId,
      thread: thread(),
      initialView: { messageId: "22222222-0000-4000-8000-000000000001" },
    })
    expect(html.match(/data-located="true"/g)?.length).toBe(1)
  })

  it("shows a loading state before the thread loads and an error with retry", () => {
    const loading = render({ threadId, thread: null, loading: true })
    expect(loading).toContain("加载中")
    const error = render({
      threadId,
      thread: null,
      error: { code: "AUTH_REQUIRED", message: "登录状态已失效" },
      onReload: () => undefined,
    })
    expect(error).toContain('role="alert"')
    expect(error).toContain("登录状态已失效")
    expect(error).toContain("重试")
  })
})

describe("StudioConversation job rows", () => {
  it("shows a running job with a reachable stop action", () => {
    const html = render({
      threadId,
      thread: thread(),
      jobs: [job()],
    })
    expect(html).toContain('data-testid="conversation-job"')
    expect(html).toContain("生成中 · 绘制原型")
    expect(html).toContain('aria-label="停止"')
  })

  it("shows a queued command with its text and a withdraw action", () => {
    const queuedJob = job({
      jobId: "job-queued",
      status: "queued",
      steps: [],
    })
    const html = render({
      threadId,
      thread: thread({
        messages: [
          ...(thread().messages ?? []),
          message({
            id: "44444444-0000-4000-8000-000000000001",
            content: "试算放到右侧抽屉里。",
            jobId: "job-queued",
          }),
        ],
      }),
      jobs: [queuedJob],
    })
    expect(html).toContain("排队中")
    expect(html).toContain("试算放到右侧抽屉里。")
    expect(html).toContain('aria-label="撤回"')
  })

  it("shows a paused job awaiting input and a retryable failure", () => {
    const awaiting = render({
      threadId,
      thread: thread(),
      jobs: [job({ status: "needs_input", steps: [] })],
    })
    expect(awaiting).toContain("任务已暂停")
    const failed = render({
      threadId,
      thread: thread(),
      jobs: [
        job({
          status: "failed",
          retryable: true,
          steps: [
            { stepId: "d1", kind: "document", status: "failed", attempt: 1 },
          ],
        }),
      ],
    })
    expect(failed).toContain("失败")
    expect(failed).toContain('aria-label="重试"')
  })
})

describe("StudioConversation review proposal", () => {
  const proposal = {
    proposalId: "eeeeeeee-0000-4000-8000-000000000001",
    protoId: protoV1.artifactId,
    docId: docV1.artifactId,
    expiresAt: "2026-12-30T05:00:00Z",
    gaps: [
      {
        code: "PENDING_RULE",
        message: "负净资产规则待确认",
        blocking: false,
      },
    ],
  }

  it("offers confirm and withdraw actions for an active proposal", () => {
    const html = render({
      threadId,
      thread: thread({ needId: "n_1", proposal }),
      service: {
        submit: vi.fn(),
        stop: vi.fn(),
        retry: vi.fn(),
        withdrawProposal: vi.fn(),
        confirmReview: vi.fn(),
      },
    })
    expect(html).toContain('data-testid="conversation-review"')
    expect(html).toContain("确认纳入评审")
    expect(html).toContain("再改改")
    expect(html).toContain("交互原型 V1")
    expect(html).toContain("需求规格说明书 V1")
    expect(html).toContain("负净资产规则待确认")
    expect(html).not.toMatch(disabledButton("确认纳入评审"))
    expect(html).not.toMatch(disabledButton("再改改"))
  })

  it("disables confirm after expiry and without a service", () => {
    const expired = render({
      threadId,
      thread: thread({ needId: "n_1", proposal }),
      now: "2026-12-30T06:00:00Z",
      service: {
        submit: vi.fn(),
        stop: vi.fn(),
        retry: vi.fn(),
        confirmReview: vi.fn(),
      },
    })
    expect(expired).toContain("提议已过期")
    expect(expired).toMatch(disabledButton("确认纳入评审"))

    const noService = render({
      threadId,
      thread: thread({ needId: "n_1", proposal }),
    })
    expect(noService).toContain('data-testid="conversation-review"')
    expect(noService).toContain("再改改")
    expect(noService).toMatch(disabledButton("确认纳入评审"))
    expect(noService).toMatch(disabledButton("再改改"))
  })
})

describe("StudioConversation artifacts slot", () => {
  it("passes the author slot with selected ref, refs and job", () => {
    const slots: ConversationArtifactsSlot[] = []
    const html = render({
      threadId,
      thread: thread({ needId: "n_1" }),
      jobs: [job()],
      artifacts: {
        selectedRef: protoV1,
        onSelectChange: vi.fn(),
        render: (slot) => {
          slots.push(slot)
          return (
            <div
              data-testid="conversation-artifacts"
              data-mode={slot.mode}
              data-selected={slot.selectedRef?.artifactId ?? ""}
            />
          )
        },
      },
    })
    expect(html).toContain('data-testid="conversation-artifacts"')
    expect(html).toContain('data-mode="author"')
    expect(slots).toHaveLength(1)
    expect(slots[0].needId).toBe("n_1")
    expect(slots[0].selectedRef?.artifactId).toBe(protoV1.artifactId)
    expect(
      slots[0].visibleRefs.map((ref) => ref.artifactId)
    ).toEqual([protoV1.artifactId, docV1.artifactId])
    expect(slots[0].job?.jobId).toBe(job().jobId)
    expect(typeof slots[0].onSelect).toBe("function")
    expect(typeof slots[0].onClose).toBe("function")
    expect(typeof slots[0].onStop).toBe("function")
  })

  it("opens the pane for an active job even without a selection", () => {
    const html = render({
      threadId,
      thread: thread(),
      jobs: [job()],
      artifacts: {
        render: (slot) => (
          <div
            data-testid="conversation-artifacts"
            data-has-selection={slot.selectedRef ? "true" : "false"}
          />
        ),
      },
    })
    expect(html).toContain('data-testid="conversation-artifacts"')
    expect(html).toContain('data-has-selection="false"')
  })

  it("keeps the pane closed for a pure discussion without selection or job", () => {
    const html = render({
      threadId,
      thread: thread(),
      artifacts: {
        render: () => <div data-testid="conversation-artifacts" />,
      },
    })
    expect(html).not.toContain('data-testid="conversation-artifacts"')
  })

  it("restores the selected artifact from the initial view", () => {
    const html = render({
      threadId,
      thread: thread({ needId: "n_1" }),
      artifacts: {
        render: (slot) => (
          <div
            data-testid="conversation-artifacts"
            data-selected={slot.selectedRef?.artifactId ?? ""}
          />
        ),
      },
      initialView: { artifactId: docV1.artifactId },
    })
    expect(html).toContain('data-testid="conversation-artifacts"')
    expect(html).toContain(`data-selected="${docV1.artifactId}"`)
  })
})

describe("StudioConversation recent threads", () => {
  it("lists recent threads with an active marker and a new-thread action", () => {
    const html = render({
      threadId,
      thread: thread(),
      recentThreads: [
        {
          threadId,
          title: "会员定级讨论",
          needId: "n_1",
          updatedAt: "2026-12-30T02:05:00Z",
        },
        {
          threadId: "thread-2",
          title: "积分兑换流程",
          needId: null,
          updatedAt: "2026-12-29T09:00:00Z",
        },
      ],
      onOpenThread: () => undefined,
      onNewThread: () => undefined,
    })
    expect(html).toContain('data-testid="conversation-threads"')
    expect(html).toContain("最近对话")
    expect(html).toContain("会员定级讨论")
    expect(html).toContain("积分兑换流程")
    expect(html).toContain('data-thread-id="thread-2"')
    expect(html).toContain('aria-current="true"')
    expect(html).toContain("新对话")
  })

  it("hides the rail entirely without injected threads", () => {
    const html = render({ threadId, thread: thread() })
    expect(html).not.toContain('data-testid="conversation-threads"')
  })
})
