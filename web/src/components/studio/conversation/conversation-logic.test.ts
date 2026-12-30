import { describe, expect, it } from "vitest"
import type {
  ArtifactRef,
  Command,
  ConfirmReview,
  JobView,
  Message,
  Proposal,
  ThreadView,
} from "@/lib/studio/generated"
import {
  confirmReviewInput,
  evaluateSubmit,
  formatConversationError,
  isNearBottom,
  jobRowView,
  jobStatusText,
  latestHeadRef,
  MAX_COMMAND_LENGTH,
  primaryJob,
  proposalStatus,
  proposalVersionLabels,
  queuedJobText,
  renderableMessages,
  retryStepId,
  shouldSubmitOnEnter,
  visibleArtifactRefs,
  withdrawProposalInput,
} from "@/components/studio/conversation/conversation-logic"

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

const protoV2: ArtifactRef = {
  ...baseRef,
  artifactId: "aaaaaaaa-0000-4000-8000-000000000002",
  kind: "prototype",
  version: 2,
  createdAt: "2026-12-30T03:00:00Z",
}

const docV1: ArtifactRef = {
  ...baseRef,
  artifactId: "bbbbbbbb-0000-4000-8000-000000000001",
  kind: "document",
  version: 1,
  createdAt: "2026-12-30T04:00:00Z",
}

const job = (extra: Partial<JobView> = {}): JobView => ({
  jobId: "65717d46-3b07-4c99-810d-3da4935da61d",
  threadId: "cdce21e1-6add-4cf8-bdac-d94b7a04177e",
  messageId: "51da55a8-8b49-41fa-ac75-1cc32c234450",
  attempt: 1,
  status: "running",
  latestSeq: 3,
  revision: 2,
  ...extra,
})

const userMessage = (extra: Partial<Message> = {}): Message => ({
  id: "11111111-0000-4000-8000-000000000001",
  role: "user",
  content: "存量客户不变，新客户按净资产定级，帮我画个原型。",
  createdAt: "2026-12-30T02:00:00Z",
  ...extra,
})

const thread = (extra: Partial<ThreadView> = {}): ThreadView => ({
  threadId: "cdce21e1-6add-4cf8-bdac-d94b7a04177e",
  title: "会员定级讨论",
  revision: 3,
  messages: [userMessage()],
  ...extra,
})

const proposal = (extra: Partial<Proposal> = {}): Proposal => ({
  proposalId: "eeeeeeee-0000-4000-8000-000000000001",
  protoId: protoV2.artifactId,
  docId: docV1.artifactId,
  expiresAt: "2026-12-30T05:00:00Z",
  gaps: [{ code: "PENDING_RULE", message: "负净资产规则待确认", blocking: false }],
  ...extra,
})

describe("shouldSubmitOnEnter", () => {
  it("submits on plain Enter only", () => {
    expect(
      shouldSubmitOnEnter({ key: "Enter", shiftKey: false, isComposing: false })
    ).toBe(true)
    expect(
      shouldSubmitOnEnter({ key: "Enter", shiftKey: true, isComposing: false })
    ).toBe(false)
    expect(
      shouldSubmitOnEnter({ key: "Enter", shiftKey: false, isComposing: true })
    ).toBe(false)
    expect(
      shouldSubmitOnEnter({ key: "a", shiftKey: false, isComposing: false })
    ).toBe(false)
  })
})

describe("evaluateSubmit", () => {
  const base = {
    commandId: "ab43118c-53e3-4403-b7e0-59201b625bcc",
    expectedRevision: 3,
    create: false,
  }

  it("ignores empty and whitespace-only text", () => {
    expect(evaluateSubmit({ ...base, text: "", jobs: [] })).toEqual({
      action: "ignore",
      notice: null,
    })
    expect(
      evaluateSubmit({ ...base, text: "   \n\t ", jobs: [] })
    ).toEqual({ action: "ignore", notice: null })
  })

  it("rejects text beyond the contract length limit", () => {
    const result = evaluateSubmit({
      ...base,
      text: "a".repeat(MAX_COMMAND_LENGTH + 1),
      jobs: [],
    })
    expect(result.action).toBe("reject")
    if (result.action === "reject") expect(result.notice).toContain("8000")
  })

  it("rejects a second command while one is already queued", () => {
    const result = evaluateSubmit({
      ...base,
      text: "再改改",
      jobs: [job({ status: "queued" })],
    })
    expect(result.action).toBe("reject")
    if (result.action === "reject") {
      expect(result.notice).toContain("已有一条排队指令")
    }
  })

  it("queues after the active job with an explanatory notice", () => {
    const result = evaluateSubmit({
      ...base,
      text: "试算放到抽屉里。",
      jobs: [job({ status: "running" })],
    })
    expect(result.action).toBe("submit")
    if (result.action === "submit") {
      expect(result.command.queuePolicy).toBe("afterActive")
      expect(result.notice).toContain("已排队")
      expect(result.command.text).toBe("试算放到抽屉里。")
    }
  })

  it("submits a normal command with trimmed text and passthrough fields", () => {
    const result = evaluateSubmit({
      commandId: "cmd-1",
      expectedRevision: 0,
      create: true,
      text: "  存量不变，帮我分析影响。\n ",
      bizCode: "DEMO_MEMBER",
      view: { kind: "prototype", artifactId: protoV1.artifactId },
      jobs: [],
    })
    expect(result.action).toBe("submit")
    if (result.action === "submit") {
      const command: Command = result.command
      expect(command.create).toBe(true)
      expect(command.text).toBe("存量不变，帮我分析影响。")
      expect(command.bizCode).toBe("DEMO_MEMBER")
      expect(command.expectedRevision).toBe(0)
      expect(command.view).toEqual({
        kind: "prototype",
        artifactId: protoV1.artifactId,
      })
      expect(command.queuePolicy).toBeUndefined()
      expect(result.notice).toBeNull()
    }
  })
})

describe("job helpers", () => {
  it("finds the queued user message text by job id", () => {
    const queuedJob = job({ jobId: "job-queued", status: "queued" })
    const view = thread({
      messages: [
        userMessage(),
        userMessage({
          id: "11111111-0000-4000-8000-000000000002",
          content: "试算放到右侧抽屉里。",
          jobId: "job-queued",
        }),
      ],
    })
    expect(queuedJobText(view, queuedJob)).toBe("试算放到右侧抽屉里。")
    expect(queuedJobText(view, job({ jobId: "missing" }))).toBe("")
    expect(queuedJobText(null, queuedJob)).toBe("")
  })

  it("prefers the failed step for retry, then canceled, then current step", () => {
    const withSteps = job({
      status: "failed",
      stepId: "p1",
      steps: [
        { stepId: "p1", kind: "prototype", status: "succeeded", attempt: 1 },
        { stepId: "d1", kind: "document", status: "failed", attempt: 1 },
      ],
    })
    expect(retryStepId(withSteps)).toBe("d1")
    const canceledStep = job({
      stepId: "p1",
      steps: [
        { stepId: "p1", kind: "prototype", status: "canceled", attempt: 1 },
      ],
    })
    expect(retryStepId(canceledStep)).toBe("p1")
    expect(retryStepId(job({ stepId: "p2" }))).toBe("p2")
    expect(retryStepId(job({}))).toBeNull()
  })

  it("describes job status with the running step label", () => {
    const running = job({
      steps: [
        { stepId: "p1", kind: "prototype", status: "running", attempt: 1 },
      ],
    })
    expect(jobStatusText(running)).toBe("生成中 · 绘制原型")
    expect(jobStatusText(job({ status: "queued" }))).toBe("排队中")
  })

  it("picks the executing job before the queued one", () => {
    const queued = job({ jobId: "j-queued", status: "queued" })
    const running = job({ jobId: "j-running", status: "running" })
    expect(primaryJob([queued, running])?.jobId).toBe("j-running")
    expect(primaryJob([queued])?.jobId).toBe("j-queued")
    expect(primaryJob([])).toBeNull()
    expect(
      primaryJob([job({ jobId: "j-done", status: "succeeded" })])
    ).toBeNull()
  })
})

describe("artifact refs", () => {
  it("collects visible refs deduped by id and sorted by kind then version", () => {
    const view = thread({
      heads: { prototype: protoV2, document: docV1 },
      messages: [
        userMessage({ artifactRefs: [protoV1] }),
        userMessage({ artifactRefs: [protoV2, protoV1] }),
      ],
    })
    expect(
      visibleArtifactRefs(view).map((ref) => ref.artifactId)
    ).toEqual([
      protoV1.artifactId,
      protoV2.artifactId,
      docV1.artifactId,
    ])
    expect(visibleArtifactRefs(null)).toEqual([])
  })

  it("selects the newest head for auto-open", () => {
    expect(latestHeadRef({ prototype: protoV2, document: docV1 })).toEqual(
      docV1
    )
    expect(latestHeadRef({ prototype: protoV2 })).toEqual(protoV2)
    expect(latestHeadRef({})).toBeNull()
    expect(latestHeadRef(null)).toBeNull()
  })
})

describe("review proposal", () => {
  it("marks proposals expired only when now is provided and past", () => {
    const active = proposal()
    expect(proposalStatus(active, "2026-12-30T04:59:00Z")).toBe("active")
    expect(proposalStatus(active, "2026-12-30T05:00:01Z")).toBe("expired")
    expect(proposalStatus(active, null)).toBe("active")
    expect(proposalStatus({ ...active, expiresAt: "" }, null)).toBe("active")
  })

  it("builds a confirm input only for a bound need and an active proposal", () => {
    const view = thread({ needId: "n_1", revision: 4 })
    const input = confirmReviewInput(view, proposal(), "2026-12-30T04:00:00Z")
    expect(input).not.toBeNull()
    if (input) {
      expect(input.needId).toBe("n_1")
      const body: ConfirmReview = input.body
      expect(body.threadId).toBe(view.threadId)
      expect(body.proposalId).toBe(proposal().proposalId)
      expect(body.expectedRevision).toBe(4)
      expect(body.protoId).toBe(protoV2.artifactId)
      expect(body.docId).toBe(docV1.artifactId)
    }
    expect(
      confirmReviewInput(view, proposal(), "2026-12-30T06:00:00Z")
    ).toBeNull()
    expect(
      confirmReviewInput(thread({ needId: null }), proposal(), null)
    ).toBeNull()
  })

  it("builds a withdraw command carrying the thread revision", () => {
    const view = thread({ revision: 5 })
    const command = withdrawProposalInput(view, proposal(), "cmd-w")
    expect(command).toEqual({
      commandId: "cmd-w",
      action: "withdraw_proposal",
      proposalId: proposal().proposalId,
      expectedRevision: 5,
    })
    expect(withdrawProposalInput(view, null, "cmd-w")).toBeNull()
  })

  it("labels proposal versions from visible refs", () => {
    const labels = proposalVersionLabels(proposal(), [
      protoV1,
      protoV2,
      docV1,
    ])
    expect(labels).toEqual(["交互原型 V2", "需求规格说明书 V1"])
    expect(
      proposalVersionLabels(
        { ...proposal(), protoId: "missing" },
        [protoV2, docV1]
      )
    ).toEqual(["版本已不可用", "需求规格说明书 V1"])
    expect(proposalVersionLabels({ ...proposal(), protoId: null, docId: null }, [])).toEqual([])
  })
})

describe("job row classification", () => {
  it("maps statuses onto the four feed row kinds", () => {
    expect(jobRowView(job({ status: "queued" })).kind).toBe("queued")
    expect(jobRowView(job({ status: "running" })).kind).toBe("executing")
    expect(jobRowView(job({ status: "canceling" })).kind).toBe("executing")
    expect(jobRowView(job({ status: "needs_input" })).kind).toBe(
      "awaiting-input"
    )
    expect(
      jobRowView(job({ status: "failed", retryable: true })).kind
    ).toBe("retryable")
    expect(
      jobRowView(job({ status: "canceled", retryable: false })).kind
    ).toBe("ended")
    expect(jobRowView(job({ status: "succeeded" })).kind).toBe("ended")
  })
})

describe("feed helpers", () => {
  it("skips empty assistant placeholders and keeps other roles", () => {
    const messages: Message[] = [
      userMessage(),
      userMessage({
        id: "m2",
        role: "assistant",
        content: "",
        jobId: "job-1",
      }),
      userMessage({ id: "m3", role: "assistant", content: "分析如下。" }),
      userMessage({ id: "m4", role: "delta", content: "流式内容" }),
      userMessage({ id: "m5", role: "system", content: "提示" }),
    ]
    expect(renderableMessages(messages).map((item) => item.id)).toEqual([
      "11111111-0000-4000-8000-000000000001",
      "m3",
      "m4",
      "m5",
    ])
    expect(renderableMessages(undefined)).toEqual([])
  })

  it("detects when the feed is pinned near the bottom", () => {
    expect(isNearBottom(920, 1000, 80)).toBe(true)
    expect(isNearBottom(700, 1000, 80)).toBe(false)
  })
})

describe("formatConversationError", () => {
  it("keeps structured and plain errors, falls back to a generic message", () => {
    expect(formatConversationError({ message: "会话不可用" })).toBe(
      "会话不可用"
    )
    expect(formatConversationError("网络中断")).toBe("网络中断")
    expect(formatConversationError(null)).toContain("失败")
  })
})
