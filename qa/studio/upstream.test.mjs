import assert from 'node:assert/strict'
import test from 'node:test'
import { startUpstream } from './upstream.mjs'
import { turns } from './scenario.mjs'

test('内置原型模型上游按轮次返回自包含 HTML，并拒绝未知请求', async () => {
  const upstream = await startUpstream()
  const chat = (payload) => fetch(upstream.url + '/v1/chat/completions', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ messages: [{ role: 'user', content: JSON.stringify(payload) }] }),
  })
  try {
    const ok = await chat({ request: turns[1][0], mode: 'create' })
    assert.equal(ok.status, 200)
    const body = await ok.json()
    assert.match(body.choices[0].message.content, /交互原型 P1/)
    assert.equal(upstream.events.filter(event => event.operation === 'model.prototype').length, 1)

    const invalid = await chat({ request: '未知输入', mode: 'create' })
    assert.equal(invalid.status, 422)
  } finally {
    await upstream.close()
  }
})
