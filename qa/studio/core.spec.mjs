import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { test, expect } from '@playwright/test'
import { discussion, turns } from './scenario.mjs'

const { A15_API: api, A15_WEB: web, A15_MODE: mode } = process.env
const studio = api + '/api/v1/studio'
const fixture = mode === 'mock'
const readEvidence = fileURLToPath(new URL('./db-evidence.py', import.meta.url))
const db = () => JSON.parse(execFileSync(process.env.A15_PYTHON, [readEvidence, process.env.A15_DB]))

async function read(request, path) {
  const response = await request.get(studio + path)
  expect(response.status(), 'GET ' + path).toBe(200)
  return response.json()
}

test.beforeEach(async ({ context }) => {
  await context.route('**/*', route => {
    const origin = new URL(route.request().url()).origin
    return [api, web].includes(origin) ? route.continue() : route.abort()
  })
})

test('灰度关闭后仍可访问旧需求入口', async ({ page, request }) => {
  test.skip(mode !== 'legacy', '仅旧版配置')
  expect(await read(request, '/capabilities')).toMatchObject({
    studio: false, discussion: false, prototype: false, document: false, review: false,
  })
  const old = await request.get(api + '/api/v1/needs')
  expect(old.status()).toBe(200)
  await page.goto('/think')
  await expect(page.getByRole('region', { name: '对话工作区' })).toHaveCount(0)
  await page.goto('/needs')
  await expect(page.getByRole('heading', { name: '我的需求' })).toBeVisible()
  await expect(page.getByRole('tab', { name: '待评审' })).toHaveCount(0)
})

test('从会话生成并续改原型、生成规格、评审和回访', async ({ page, request }, info) => {
  test.skip(mode === 'legacy', '仅创作配置')
  const errors = []
  page.on('pageerror', error => errors.push(error.name))
  const composer = page.getByRole('textbox', { name: '聊需求', exact: true })
  const sendButton = page.getByRole('button', { name: '发送', exact: true })
  const close = () => page.getByRole('button', { name: '关闭预览', exact: true }).click()
  const frame = page.frameLocator('iframe[title$="隔离预览"]')
  const version = page.getByRole('combobox', { name: '版本', exact: true })
  const search = page.getByRole('searchbox', { name: '搜索需求' })
  const pending = page.getByRole('tab', { name: '待评审' })
  const review = page.getByRole('button', { name: '确认纳入评审' })
  const mobile = page.viewportSize().width <= 760
  const workspace = page.getByRole('main')
  const artifactPane = page.getByTestId('studio-artifacts')
  let threadId

  async function checkpoint(name) {
    await expect.poll(() => page.evaluate(() => {
      const rect = document.getElementById('app')?.getBoundingClientRect()
      const app = document.getElementById('app')
      return document.documentElement.scrollWidth <= innerWidth
        && (!app || app.scrollWidth <= Math.ceil(rect.width))
    }), { message: name + ' 无横向溢出' }).toBe(true)
    if (mobile && await artifactPane.isVisible()) {
      const paneWidth = (await artifactPane.boundingBox()).width
      expect.soft(paneWidth, name + ' 移动端作品区覆盖整页').toBeGreaterThanOrEqual(page.viewportSize().width - 1)
    }
    if (mobile && name === '05-needs') {
      const contentWidth = (await workspace.boundingBox()).width
      expect.soft(contentWidth, '窄屏需求列表应占可视区主要宽度').toBeGreaterThan(page.viewportSize().width / 2)
    }
    if (fixture) await page.screenshot({ path: info.outputPath(name + '.png'), animations: 'disabled' })
  }

  async function send(index, { double = false } = {}) {
    await expect(composer).toBeVisible()
    await composer.fill(turns[index][0])
    const submitted = page.waitForResponse(response => response.request().method() === 'POST'
      && /\/studio\/threads\/[^/]+\/commands$/.test(response.url()), { timeout: 15_000 })
    await (double ? sendButton.dblclick() : sendButton.click())
    const receipt = await submitted
    expect(receipt.status(), '本轮命令被受理').toBe(202)
    const body = await receipt.json()
    threadId ??= body.threadId
    expect(body.threadId, '所有命令沿用同一会话').toBe(threadId)
    await expect(page).toHaveURL(new RegExp('/think/' + threadId))
    let job
    await expect.poll(async () => {
      job = await read(request, '/jobs/' + body.jobId)
      return job.status
    }, { timeout: fixture ? 18_000 : 120_000, message: '等待作业终态' })
      .toMatch(/^(succeeded|failed|partial|canceled|needs_input)$/)
    expect(job.status, JSON.stringify({ errorCode: job.errorCode, steps: job.steps })).toBe('succeeded')
    return read(request, '/threads/' + threadId)
  }

  async function verifyPrototype(number) {
    await expect(page.locator('iframe[title$="隔离预览"]')).toHaveAttribute('sandbox', 'allow-scripts')
    if (fixture) await expect(frame.getByRole('heading', { name: '交互原型 P' + number })).toBeVisible()
  }

  async function openGeneratedSpec(number) {
    const document = page.getByTestId('document-view')
    const link = page.getByRole('button', { name: '需求规格说明书 V' + number, exact: true })
    await expect(link).toBeVisible()
    await expect.soft(document, '生成规格后自动展开作品区').toBeVisible({ timeout: 4_000 })
    if (!(await document.isVisible())) await link.click()
    await expect(document).toContainText('验收要点')
  }

  async function calculate(values, drawer = true) {
    if (!fixture) return
    if (drawer) await frame.getByRole('button', { name: '打开试算抽屉' }).click()
    for (const [input, level] of values) {
      await frame.getByRole('textbox', { name: '净资产' }).fill(input)
      await frame.getByRole('button', { name: '试算', exact: true }).click()
      await expect(frame.getByRole('status')).toHaveText(level)
    }
    if (drawer) await frame.getByRole('button', { name: '关闭抽屉' }).click()
  }

  await page.goto('/think')
  await checkpoint('00-entry')
  const capabilities = await read(request, '/capabilities')
  expect(capabilities).toMatchObject({
    studio: true, discussion: true, prototype: true, document: true, review: true,
  })
  const biz = page.getByRole('combobox', { name: '业务空间', exact: true })
  const bizLabel = process.env.A15_BIZ_LABEL || 'A15 合成会员业务'
  await expect(biz.getByRole('option', { name: bizLabel })).toHaveCount(1)
  await biz.selectOption({ label: bizLabel })
  await expect(biz).toHaveValue(capabilities.bizLines.find(line => line.name === bizLabel).code)
  await expect(composer).toHaveCount(1)

  await test.step('T02 纯讨论只留下会话', async () => {
    const view = await send(0)
    expect(view.needId).toBeNull()
    if (fixture) {
      await expect(page.getByText(discussion, { exact: true })).toBeVisible()
      expect(db()).toMatchObject({ needs: [], bindings: [], artifacts: [] })
    }
    await checkpoint('01-discussion')
  })

  let p1, p3, p4, d2, needId, title
  await test.step('T03 双击首稿、自动展开和刷新', async () => {
    const view = await send(1, { double: true })
    needId = view.needId
    p1 = view.heads.prototype
    expect(p1.version).toBe(1)
    title = (await read(request, '/needs/' + needId)).name
    expect(title).toBeTruthy()
    expect((await read(request, '/needs?scope=tracked')).items.some(row => row.needId === needId)).toBe(false)
    expect((await read(request, '/needs?scope=drafts')).items.some(row => row.needId === needId)).toBe(true)
    if (fixture) expect(db()).toMatchObject({
      needs: [{ id: needId }], bindings: [{ need_id: needId }], artifacts: [{ version: 1 }],
    })
    await verifyPrototype(1)
    await checkpoint('02-prototype-first')
    await page.reload()
    await expect(version).toHaveValue(p1.artifactId)
    await close()
  })

  await test.step('T04 从内联试算续改为抽屉并查看历史', async () => {
    const second = (await send(2)).heads.prototype
    expect(second.version).toBe(2)
    await verifyPrototype(2)
    await calculate([['100000', '黄金会员']], false)
    await close()
    p3 = (await send(3)).heads.prototype
    expect(p3.version).toBe(3)
    await verifyPrototype(3)
    await calculate([
      ['99999', '普通会员'], ['100000', '黄金会员'],
      ['499999', '黄金会员'], ['500000', '白金会员'],
    ])
    await version.selectOption(p1.artifactId)
    await verifyPrototype(1)
    expect((await read(request, '/threads/' + threadId)).heads.prototype.artifactId).toBe(p3.artifactId)
    await version.selectOption(p3.artifactId)
    await verifyPrototype(3)
    await checkpoint('03-prototype-revised')
    await close()
  })

  await test.step('T05、T06 规格引用和原型文档一起更新', async () => {
    const d1 = (await send(4)).heads.document
    expect(d1.version).toBe(1)
    expect((await read(request, '/artifacts/' + d1.artifactId)).sourceProtoId).toBe(p3.artifactId)
    await openGeneratedSpec(1)
    await checkpoint('04-specification')
    await close()
    const updated = await send(5)
    p4 = updated.heads.prototype
    d2 = updated.heads.document
    expect([p4.version, d2.version]).toEqual([4, 2])
    expect((await read(request, '/artifacts/' + d2.artifactId)).sourceProtoId).toBe(p4.artifactId)
    expect((await read(request, '/artifacts/' + d1.artifactId)).sourceProtoId).toBe(p3.artifactId)
    await openGeneratedSpec(2)
    if (fixture) await expect(page.getByTestId('document-view')).toContainText('负净资产按最低等级')
    await close()
  })

  await test.step('T08、T14 显式确认评审、列表搜索、详情与继续讨论', async () => {
    const proposed = await send(6)
    expect(proposed.review).toBeNull()
    expect(proposed.proposal).toMatchObject({ protoId: p4.artifactId, docId: d2.artifactId })
    await expect(review).toBeVisible()
    const confirmation = page.waitForResponse(response => response.request().method() === 'POST'
      && response.url().endsWith('/reviews'), { timeout: 15_000 })
    await review.click()
    expect((await confirmation).status()).toBe(201)

    await page.getByRole('link', { name: /我的需求/ }).click()
    await expect(page.getByRole('heading', { name: '我的需求' })).toBeVisible()
    await pending.click()
    await search.fill(title.slice(0, 8))
    const row = page.getByRole('button', { name: '打开需求：' + title })
    await expect(row).toBeVisible()
    await checkpoint('05-needs')
    await row.click()
    await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible()
    await expect(page.getByText('评审版本 R1')).toBeVisible()
    await checkpoint('06-detail')
    const detail = await read(request, '/needs/' + needId)
    expect(detail.review).toMatchObject({ number: 1, protoId: p4.artifactId, docId: d2.artifactId })
    await page.getByRole('button', { name: /查看交互原型 V4/ }).click()
    await verifyPrototype(4)
    await calculate([['-1', '普通会员']])
    await close()
    await page.getByRole('button', { name: /查看需求规格说明书 V2/ }).click()
    await expect(page.getByTestId('document-view')).toContainText('验收要点')
    await close()
    await page.getByRole('button', { name: '继续讨论' }).click()
    await expect(page).toHaveURL(new RegExp('/think/' + threadId + '(?:\\?|$)'))
    await page.reload()
    await expect(composer).toBeVisible()
    await checkpoint('07-resumed')
  })

  if (fixture) {
    const evidence = db()
    expect(evidence.threads).toHaveLength(1)
    expect(evidence.jobs.map(job => job.status)).toEqual(Array(7).fill('succeeded'))
    expect(evidence.reviews).toHaveLength(1)
    const prototypes = evidence.artifacts.filter(item => item.kind === 'prototype')
    expect(prototypes.map(item => item.parent_id)).toEqual([null, ...prototypes.slice(0, -1).map(item => item.id)])
    expect(evidence.artifacts.find(item => item.kind === 'document' && item.version === 2).snapshot_id)
      .toBe(prototypes.at(-1).snapshot_id)
    for (const job of evidence.jobs) {
      const events = evidence.events.filter(event => event.job_id === job.id)
      expect(events.map(event => event.seq)).toEqual(Array.from({ length: job.latest_seq }, (_, i) => i + 1))
      expect(events.at(-1).type).toBe('job.finished')
    }
  }
  expect(errors).toEqual([])
})
