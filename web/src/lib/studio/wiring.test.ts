import { describe, expect, it, vi } from "vitest"
import { StudioClient } from "@/lib/studio/client"
import {
  artifactPreviewUrl,
  createConversationService,
  createDetailService,
  createNeedsService,
} from "@/lib/studio/wiring"

type RecordedCall = { url: string; init?: RequestInit }

const makeClient = (status = 200, body: unknown = {}) => {
  const calls: RecordedCall[] = []
  const fetcher = async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(input), init })
    return {
      ok: status >= 200 && status < 300,
      status,
      json: async () => body,
      text: async () => "",
    } as Response
  }
  return { client: new StudioClient("http://api.test", fetcher), calls }
}

const receipt = { accepted: true, threadId: "t_1", revision: 3 }

describe("createConversationService", () => {
  const job = {
    jobId: "j_9",
    threadId: "t_1",
    messageId: "m_1",
    attempt: 2,
    status: "running" as const,
    latestSeq: 4,
    revision: 3,
  }

  it("submit posts the command to the thread channel with commandId key", async () => {
    const { client, calls } = makeClient(202, receipt)
    const reload = vi.fn()
    const service = createConversationService({
      client,
      getThreadId: () => "t_1",
      reload,
    })
    const command = {
      commandId: "c_1",
      create: true,
      text: "帮我分析",
      expectedRevision: 0,
    }
    const result = await service.submit(command)
    expect(result).toEqual(receipt)
    expect(calls[0].url).toBe("http://api.test/api/v1/studio/threads/t_1/commands")
    const headers = new Headers(calls[0].init?.headers)
    expect(headers.get("Idempotency-Key")).toBe("c_1")
    expect(reload).toHaveBeenCalled()
  })

  it("submit rejects before any request when no thread is bound", async () => {
    const { client, calls } = makeClient(202, receipt)
    const service = createConversationService({
      client,
      getThreadId: () => null,
      reload: () => {},
    })
    await expect(
      service.submit({ commandId: "c_2", text: "x", expectedRevision: 0 })
    ).rejects.toMatchObject({ code: "THREAD_REQUIRED" })
    expect(calls).toHaveLength(0)
  })

  it("stop cancels the job with the current attempt and reloads", async () => {
    const { client, calls } = makeClient(202, {})
    const reload = vi.fn()
    const service = createConversationService({
      client,
      getThreadId: () => "t_1",
      reload,
    })
    await service.stop(job)
    expect(calls[0].url).toBe(
      "http://api.test/api/v1/studio/jobs/j_9/cancel"
    )
    expect(JSON.parse(String(calls[0].init?.body))).toEqual({
      expectedAttempt: 2,
    })
    expect(reload).toHaveBeenCalled()
  })

  it("retry posts attempt and stepId, withdraw uses the command channel", async () => {
    const { client, calls } = makeClient(202, receipt)
    const service = createConversationService({
      client,
      getThreadId: () => "t_1",
      reload: () => {},
    })
    await service.retry(job, "plan")
    expect(calls[0].url).toBe("http://api.test/api/v1/studio/jobs/j_9/retry")
    expect(JSON.parse(String(calls[0].init?.body))).toEqual({
      expectedAttempt: 2,
      stepId: "plan",
    })
    await service.withdrawProposal?.({
      commandId: "c_3",
      action: "withdraw_proposal",
      proposalId: "p_1",
      expectedRevision: 4,
    })
    expect(calls[1].url).toBe(
      "http://api.test/api/v1/studio/threads/t_1/commands"
    )
    expect(JSON.parse(String(calls[1].init?.body))).toMatchObject({
      action: "withdraw_proposal",
      proposalId: "p_1",
    })
  })

  it("confirmReview posts to the need review channel", async () => {
    const { client, calls } = makeClient(201, { ok: true })
    const reload = vi.fn()
    const service = createConversationService({
      client,
      getThreadId: () => "t_1",
      reload,
    })
    await service.confirmReview?.({
      needId: "n_1",
      body: {
        threadId: "t_1",
        proposalId: "p_1",
        expectedRevision: 4,
        protoId: "a_1",
        docId: "a_2",
      },
    })
    expect(calls[0].url).toBe(
      "http://api.test/api/v1/studio/needs/n_1/reviews"
    )
    expect(reload).toHaveBeenCalled()
  })
})

describe("createNeedsService", () => {
  it("listNeeds forwards only defined filters", async () => {
    const { client, calls } = makeClient(200, { items: [] })
    const service = createNeedsService(client)
    await service.listNeeds({
      scope: "tracked",
      stage: "developing",
      q: "定级",
      bizCode: undefined,
      cursor: undefined,
    })
    expect(calls[0].url).toBe(
      "http://api.test/api/v1/studio/needs?scope=tracked&stage=developing&q=%E5%AE%9A%E7%BA%A7"
    )
  })
})

describe("createDetailService", () => {
  it("getNeed and resume hit the need endpoints", async () => {
    const { client, calls } = makeClient(200, { needId: "n_1" })
    const service = createDetailService(client)
    await service.getNeed("n_1")
    expect(calls[0].url).toBe("http://api.test/api/v1/studio/needs/n_1")
    await service.resume?.("n_1")
    expect(calls[1].url).toBe("http://api.test/api/v1/studio/needs/n_1/resume")
    expect(JSON.parse(String(calls[1].init?.body))).toEqual({
      preferredThreadId: null,
    })
  })
})

describe("artifactPreviewUrl", () => {
  it("points at the isolated preview route of the artifact", () => {
    const { client } = makeClient()
    expect(artifactPreviewUrl(client, "a 1")).toBe(
      "http://api.test/api/v1/studio/artifacts/a%201/preview"
    )
  })
})
