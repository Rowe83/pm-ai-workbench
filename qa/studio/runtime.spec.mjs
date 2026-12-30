import { randomUUID } from 'node:crypto'
import { test, expect } from '@playwright/test'
import { turns } from './scenario.mjs'

const studio = process.env.A15_API + '/api/v1/studio'

test('产品 API 和独立 worker 对接合成上游', async ({ request }) => {
  const threadId = randomUUID()
  const fault = process.env.A15_FAULT
  let revision = 0

  async function get(path) {
    const response = await request.get(studio + path)
    expect(response.status(), path).toBe(200)
    return response.json()
  }

  async function jobDone(jobId) {
    let job
    await expect.poll(async () => {
      job = await get('/jobs/' + jobId)
      return job.status
    }, { timeout: 20_000 }).toMatch(/^(succeeded|failed|partial|canceled|needs_input)$/)
    return job
  }

  for (const [index, [text]] of turns.entries()) {
    const commandId = randomUUID()
    const response = await request.post(studio + '/threads/' + threadId + '/commands', {
      headers: { 'Idempotency-Key': commandId },
      data: { commandId, text, bizCode: 'a15_membership', expectedRevision: revision, create: index === 0 },
    })
    expect(response.status(), '命令 ' + (index + 1)).toBe(202)
    const { jobId } = await response.json()
    const job = await jobDone(jobId)
    let thread = await get('/threads/' + threadId)
    if (index === 1 && fault === 'invalid-design') {
      expect(job).toMatchObject({ status: 'failed', errorCode: 'NO_DELIVERABLE' })
      expect(thread.heads.prototype).toBeNull()
      return
    }
    if (index === 5 && fault === 'spec-503') {
      expect(job.status).toBe('partial')
      expect([thread.heads.prototype.version, thread.heads.document.version]).toEqual([4, 1])
      const retry = await request.post(studio + '/jobs/' + jobId + '/retry', {
        data: { stepId: 'document', expectedAttempt: job.attempt },
      })
      expect(retry.status()).toBe(202)
      expect((await jobDone(jobId)).status).toBe('succeeded')
      thread = await get('/threads/' + threadId)
    } else {
      expect(job.status, JSON.stringify({ errorCode: job.errorCode, steps: job.steps })).toBe('succeeded')
    }
    revision = thread.revision
  }

  const thread = await get('/threads/' + threadId)
  expect([thread.heads.prototype.version, thread.heads.document.version]).toEqual([4, 2])
  const { proposalId, protoId, docId } = thread.proposal
  const key = randomUUID()
  const review = () => request.post(studio + '/needs/' + thread.needId + '/reviews', {
    headers: { 'Idempotency-Key': key },
    data: { threadId, proposalId, protoId, docId, expectedRevision: thread.revision },
  })
  const confirmation = await review()
  expect(confirmation.status()).toBe(201)
  const replay = await review()
  expect(replay.status()).toBe(201)
  expect(await replay.json()).toEqual(await confirmation.json())
  const need = await get('/needs/' + thread.needId)
  expect(need.review).toMatchObject({ number: 1, protoId, docId })
})
