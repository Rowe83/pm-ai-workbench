import { randomUUID } from 'node:crypto'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { discussion, turns } from './scenario.mjs'

function prototype(version) {
  const calc = '<label>净资产 <input inputmode="numeric"></label><button id="calc">试算</button><output role="status"></output>'
  const controls = version === 1 ? '<label>适用范围 <select><option>新增客户</option></select></label>'
    : version === 2 ? calc : '<button id="open">打开试算抽屉</button><dialog aria-label="规则试算">' + calc + '<button id="close">关闭抽屉</button></dialog>'
  return `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>会员定级示例</title>
  <h1>交互原型 P${version}</h1><p>合成示例数据，存量会员不变</p>${controls}
  <script>
  const dialog = document.querySelector('dialog');
  if (dialog) {
    document.querySelector('#open').onclick = () => dialog.showModal();
    document.querySelector('#close').onclick = () => dialog.close();
  }
  const button = document.querySelector('#calc');
  if (button) button.onclick = () => {
    const value = Number(document.querySelector('input').value);
    document.querySelector('output').textContent =
      value >= 500000 ? '白金会员' : value >= 100000 ? '黄金会员' : '普通会员';
  };
  </script></html>`
}

const specification = (negative) => [
  '# 背景', '会员定级口径调整。', '# 目标', '核对新客户按净资产定级。',
  '# 范围', '适用新增客户，存量不变。', '# 页面与交互概览', '打开规则试算抽屉。',
  '## 业务规则', '合成示例：10 万黄金，50 万白金。', '## 例外',
  negative ? '负净资产按最低等级。' : '负净资产处理待确认。',
  '# 验收要点', '验证 99999、100000、499999、500000 的分档。',
].join('\n\n')

export async function startUpstream({ fault } = {}) {
  const events = []
  const projects = new Map()
  const runs = new Map()
  const requestRuns = new Map()
  let failedSpec = false
  const server = createServer(async (req, res) => {
    function reply(status, body) {
      res.writeHead(status, { 'content-type': 'application/json' })
      res.end(JSON.stringify(body))
    }
    const chunks = []
    try {
      for await (const chunk of req) chunks.push(chunk)
      const input = chunks.length ? JSON.parse(Buffer.concat(chunks)) : {}
      const pathname = new URL(req.url, 'http://localhost').pathname
      if (req.method === 'POST' && pathname === '/v1/chat/completions') {
        const message = JSON.parse(input.messages.at(-1).content)
        let content
        if (message.text) {
          const index = turns.findIndex(([text]) => text === message.text)
          if (index < 0) return reply(422, { error: 'unknown turn' })
          const [, intent, scope, steps, fact] = turns[index]
          const sourceMessageId = message.context.recentMessages.findLast(item => item.content === message.text)?.id
          if (!sourceMessageId) return reply(422, { error: 'missing source message' })
          content = JSON.stringify({
            intent, scope, steps,
            question: index === 0 ? discussion : null,
            sourceMessageIds: [sourceMessageId],
            changes: fact ? [{ action: 'add', fact, certainty: 'confirmed', sourceMessageId }] : [],
          })
          events.push({ operation: 'model.plan', turn: index + 1 })
        } else if (message.source_proto_id && Array.isArray(message.facts)) {
          const negative = Boolean(message.previous_markdown)
          events.push({ operation: 'model.spec', revision: negative ? 2 : 1 })
          if (negative && fault === 'spec-503' && !failedSpec) {
            failedSpec = true
            return reply(503, { error: 'injected unavailable' })
          }
          content = specification(negative)
        } else {
          return reply(422, { error: 'unknown model request' })
        }
        return reply(200, { choices: [{ message: { role: 'assistant', content } }] })
      }

      if (req.method === 'POST' && pathname === '/api/projects') {
        projects.set(input.id, { conversationId: input.conversationId })
        events.push({ operation: 'design.project' })
        return reply(201, { id: input.id, conversationId: input.conversationId })
      }
      if (req.method === 'POST' && pathname === '/api/runs') {
        const project = projects.get(input.projectId)
        const turn = turns.findIndex(([text]) => input.message?.startsWith(text))
        const version = new Map([[1, 1], [2, 2], [3, 3], [5, 4]]).get(turn)
        if (!version || project?.conversationId !== input.conversationId || !input.clientRequestId) {
          return reply(422, { error: 'unknown design request' })
        }
        const existing = requestRuns.get(input.clientRequestId)
        if (existing) {
          if (existing.version !== version || existing.projectId !== input.projectId) {
            return reply(409, { error: 'conflicting run input' })
          }
          return reply(200, { runId: existing.runId, conversationId: input.conversationId, reused: true })
        }
        const run = {
          version, projectId: input.projectId, runId: randomUUID(), polls: 0,
          status: 'running', entry: `prototype-${version}.html`,
        }
        requestRuns.set(input.clientRequestId, run)
        runs.set(run.runId, run)
        events.push({ operation: 'design.start', version })
        return reply(201, { runId: run.runId, conversationId: input.conversationId })
      }

      const [, , resource, id, action, format] = pathname.split('/')
      if (resource === 'runs' && runs.has(id)) {
        const run = runs.get(id)
        if (req.method === 'POST' && action === 'cancel') run.status = 'canceled'
        if (req.method === 'GET' && !action && ++run.polls >= 2 && run.status === 'running') {
          run.status = 'succeeded'
        }
        return reply(200, {
          status: run.status,
          deliverableValid: run.status === 'succeeded' && fault !== 'invalid-design',
          deliverableEntryFile: run.entry,
        })
      }
      if (resource === 'projects' && projects.has(id)) {
        const completed = [...runs.values()].filter(run => run.projectId === id && run.status === 'succeeded')
        if (req.method === 'GET' && !action) return reply(200, { id })
        if (req.method === 'GET' && action === 'files') {
          return reply(200, { files: completed.map(run => ({
            name: run.entry, artifactManifest: { status: 'complete', entry: run.entry },
          })) })
        }
        if (req.method === 'POST' && action === 'export' && format === 'html') {
          const selected = completed.find(run => run.entry === input.fileName)
          if (!selected) return reply(404, { error: 'unknown file' })
          events.push({ operation: 'design.export', version: selected.version })
          res.writeHead(200, { 'content-type': 'text/html', 'x-open-design-external-dependencies': '0' })
          return res.end(prototype(selected.version))
        }
      }
      return reply(404, { error: 'unknown endpoint' })
    } catch {
      return reply(400, { error: 'invalid fixture request' })
    }
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  return {
    url: 'http://127.0.0.1:' + server.address().port,
    events,
    close: () => new Promise(resolve => server.close(resolve)),
  }
}
