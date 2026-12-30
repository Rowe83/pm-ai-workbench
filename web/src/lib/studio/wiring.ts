import { StudioClient, StudioError } from "@/lib/studio/client"
import type { ConversationService } from "@/components/studio/conversation/types"
import type {
  DetailService,
  NeedsService,
} from "@/components/studio/tracking/types"
import type { NeedsListParams } from "@/components/studio/tracking/tracking-logic"

// 装配层：把 A10 客户端的通道方法包装成三个组件契约要求的服务。
// 组件不感知 HTTP；这里也不做业务判断，只做转发与统一刷新。

let sharedClient: StudioClient | null = null

export function getStudioClient(): StudioClient {
  if (!sharedClient) sharedClient = new StudioClient()
  return sharedClient
}

type ConversationServiceOptions = {
  client: StudioClient
  getThreadId: () => string | null
  reload: () => void
}

export function createConversationService({
  client,
  getThreadId,
  reload,
}: ConversationServiceOptions): ConversationService {
  const requireThread = (): string => {
    const threadId = getThreadId()
    if (!threadId) {
      throw new StudioError(
        400,
        "THREAD_REQUIRED",
        "会话尚未就绪，请稍候重试。"
      )
    }
    return threadId
  }
  return {
    async submit(command) {
      const threadId = requireThread()
      const receipt = await client.command(threadId, command)
      reload()
      return receipt
    },
    async stop(job) {
      await client.cancel(job.jobId, job.attempt)
      reload()
    },
    async retry(job, stepId) {
      const receipt = await client.retry(job.jobId, job.attempt, stepId)
      reload()
      return receipt
    },
    async withdrawProposal(proposal) {
      const threadId = requireThread()
      const receipt = await client.command(threadId, proposal)
      reload()
      return receipt
    },
    async confirmReview(input) {
      const result = await client.confirmReview(input.needId, input.body)
      reload()
      return result
    },
  }
}

export function createNeedsService(client: StudioClient): NeedsService {
  return {
    listNeeds(params: NeedsListParams) {
      const filters: Record<string, string | number | undefined> = {
        scope: params.scope,
        stage: params.stage,
        q: params.q,
        bizCode: params.bizCode,
        cursor: params.cursor,
      }
      for (const key of Object.keys(filters)) {
        const value = filters[key]
        if (value === undefined || value === null || value === "") {
          delete filters[key]
        }
      }
      return client.needs(filters)
    },
  }
}

export function createDetailService(client: StudioClient): DetailService {
  return {
    getNeed(needId: string) {
      return client.need(needId)
    },
    resume(needId: string) {
      return client.resume(needId)
    },
  }
}

export function artifactPreviewUrl(
  client: StudioClient,
  artifactId: string
): string {
  const base = client.base.endsWith("/")
    ? client.base.slice(0, -1)
    : client.base
  return `${base}/artifacts/${encodeURIComponent(artifactId)}/preview`
}

// 首页建议句：只做能力引导，不内置任何业务剧本。
// 会话内的下一步建议属于后续 AI 能力，本期不模拟。
export const CONVERSATION_SUGGESTIONS: string[] = [
  "我想调整一个业务规则，先结合业务资料帮我分析影响",
  "结合前面的讨论，把页面画成可交互原型",
  "按这版原型整理一份需求规格说明书",
]
