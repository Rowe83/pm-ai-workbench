import assert from 'node:assert/strict'
import test from 'node:test'
import { startUpstream } from './upstream.mjs'
import { turns } from './scenario.mjs'

test('上游复用相同请求，轮询后导出本轮成果，并拒绝未知请求', async () => {
  const upstream = await startUpstream()
  const call = (path, body) => fetch(upstream.url + path, body && {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
  })
  try {
    await call('/api/projects', { id: 'p', conversationId: 'c' })
    const payload = { projectId: 'p', conversationId: 'c', clientRequestId: 'job-1:prototype', message: turns[1][0] }
    const first = await (await call('/api/runs', payload)).json()
    const repeat = await (await call('/api/runs', payload)).json()
    assert.equal(first.runId, repeat.runId)
    assert.notEqual(first.runId, payload.clientRequestId)
    assert.equal(upstream.events.filter(event => event.operation === 'design.start').length, 1)
    assert.equal((await (await call('/api/runs/' + first.runId)).json()).status, 'running')
    const final = await (await call('/api/runs/' + first.runId)).json()
    assert.equal(final.status, 'succeeded')
    const html = await call('/api/projects/p/export/html', { fileName: final.deliverableEntryFile })
    assert.equal(html.headers.get('x-open-design-external-dependencies'), '0')
    assert.match(await html.text(), /交互原型 P1/)
    const invalid = await call('/api/runs', { ...payload, message: '未知输入' })
    assert.equal(invalid.status, 422)
  } finally {
    await upstream.close()
  }
})
