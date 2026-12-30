import { spawn, spawnSync } from 'node:child_process'
import { cp, mkdir, mkdtemp, rm, symlink, writeFile, open } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { once } from 'node:events'
import { startUpstream } from './upstream.mjs'

const qa = fileURLToPath(new URL('.', import.meta.url))
const repo = resolve(qa, '../..')
const mode = process.argv[2]
const python = process.env.A15_PYTHON || join(repo, 'api/.venv/bin/python')
const cli = join(qa, 'node_modules/@playwright/test/cli.js')
const baseEnv = Object.fromEntries(
  ['PATH', 'HOME', 'USERPROFILE', 'TMPDIR', 'TEMP', 'SystemRoot', 'LANG']
    .filter(key => process.env[key]).map(key => [key, process.env[key]]),
)
const label = new Date().toISOString().replaceAll(':', '-')
const evidence = resolve(process.env.A15_EVIDENCE || join(repo, 'docs/studio-acceptance/evidence'), label)
const delay = ms => new Promise(resolve => setTimeout(resolve, ms))

async function freePort() {
  const server = createServer().listen(0, '127.0.0.1')
  await once(server, 'listening')
  const { port } = server.address()
  await new Promise(resolve => server.close(resolve))
  return port
}

function localUrl(name) {
  const value = new URL(process.env[name] || 'http://missing.invalid')
  if (value.protocol !== 'http:' || value.hostname !== '127.0.0.1' || value.href !== value.origin + '/') {
    throw new Error(`${name} 必须是已授权的 127.0.0.1 HTTP 源`)
  }
  return value.origin
}

async function playwright(env) {
  const child = spawn(process.execPath, [cli, 'test'], { cwd: qa, env, stdio: 'inherit' })
  const [code] = await once(child, 'exit')
  return code ?? 1
}

async function localRun(width) {
  const output = join(evidence, String(width))
  await mkdir(output, { recursive: true })
  const scratch = await mkdtemp(join(tmpdir(), 'a15-'))
  const processes = []
  const db = join(scratch, 'studio.sqlite')
  let upstream
  try {
    upstream = await startUpstream({ fault: process.env.A15_FAULT })
    const apiPort = await freePort()
    let webPort = await freePort()
    while (webPort === apiPort) webPort = await freePort()
    const api = `http://127.0.0.1:${apiPort}`
    const web = `http://127.0.0.1:${webPort}`
    const studio = String(mode !== 'legacy')
    const env = {
      ...baseEnv, PYTHONPATH: join(repo, 'api'), PYTHONDONTWRITEBYTECODE: '1',
      DATABASE_URL: 'sqlite:///' + db, API_PORT: String(apiPort), CORS_ORIGINS: web,
      AUTO_SEED_BIZ_LINES: 'false', DEV_OPEN_ALL_BIZ_LINES: 'true',
      STUDIO_ENABLED: studio, STUDIO_WRITES_ENABLED: studio, STUDIO_OD_ENABLED: studio,
      STUDIO_DOCS_ENABLED: studio, STUDIO_REVIEW_ENABLED: studio,
      PM_OPEN_DESIGN_ENABLED: studio, PM_OPEN_DESIGN_DAEMON_URL: upstream.url,
      PM_OPEN_DESIGN_WEB_URL: upstream.url, PM_AI_GATEWAY_MODE: 'live', PM_AI_GATEWAY_BASE_URL: upstream.url,
      PM_AI_GATEWAY_API_KEY: 'a15-local', PM_AI_GATEWAY_MODEL: 'a15-local',
      NEXT_PUBLIC_API_BASE: api, NEXT_TELEMETRY_DISABLED: '1',
      A15_API: api, A15_WEB: web, A15_MODE: mode, A15_OUTPUT: output, A15_FAULT: process.env.A15_FAULT || '',
      A15_PYTHON: python, A15_DB: db, A15_WIDTH: String(width),
    }

    const bootstrap = join(qa, 'local_api.py')
    const seed = spawnSync(python, [bootstrap, 'seed'], { env, encoding: 'utf8' })
    if (seed.status !== 0) throw new Error(seed.stderr || String(seed.error))

    async function launch(name, executable, args, cwd) {
      const file = await open(join(output, name + '.log'), 'w')
      try {
        const child = spawn(executable, args, { cwd, env, stdio: ['ignore', file.fd, file.fd] })
        await once(child, 'spawn')
        processes.push(child)
      } finally {
        await file.close()
      }
    }
    async function ready(url, child) {
      const until = Date.now() + 90_000
      while (Date.now() < until && child.exitCode === null) {
        try {
          if ((await fetch(url, { signal: AbortSignal.timeout(2_000) })).ok) return
        } catch {}
        await delay(300)
      }
      throw new Error(`服务未就绪 ${url}，查阅 ${output}`)
    }
    await launch('api', python, [bootstrap, 'api'], join(repo, 'api'))
    await ready(api + '/health', processes[0])
    if (mode !== 'legacy') await launch('worker', python, [bootstrap, 'worker'], join(repo, 'api'))
    if (mode === 'api') return await playwright(env)
    const webSource = join(repo, 'web')
    const webCopy = join(scratch, 'web')
    await cp(webSource, webCopy, {
      recursive: true,
      filter: source => !/^\.(?:next|env|git)(?:\.|$)|^(?:node_modules|tsconfig\.tsbuildinfo)$/.test(source.split('/').at(-1)),
    })
    await symlink(join(webSource, 'node_modules'), join(webCopy, 'node_modules'), 'dir')

    await launch('web', process.execPath, [
      join(webCopy, 'node_modules/next/dist/bin/next'), 'dev', '--hostname', '127.0.0.1', '--port', String(webPort),
    ], webCopy)
    await ready(web + '/think', processes.at(-1))
    return await playwright(env)
  } finally {
    await Promise.all(processes.reverse().map(async child => {
      if (child.exitCode !== null || child.signalCode !== null) return
      const exited = once(child, 'exit')
      child.kill()
      const timer = setTimeout(() => child.kill('SIGKILL'), 3000)
      try { await exited } finally { clearTimeout(timer) }
    }))
    if (upstream) {
      await writeFile(join(output, 'upstream.json'), JSON.stringify(upstream.events, null, 2))
      await upstream.close()
    }
    const snapshot = spawnSync(python, [join(qa, 'db-evidence.py'), db], { encoding: 'utf8' })
    if (snapshot.status === 0) await writeFile(join(output, 'database.json'), snapshot.stdout)
    else await writeFile(join(output, 'database-error.log'), snapshot.stderr || String(snapshot.error))
    await rm(scratch, { recursive: true, force: true })
  }
}

if (mode === 'live') {
  if (process.env.A15_LIVE_SYNTHETIC !== '1') {
    throw new Error('live 需要获准的全新本地合成环境。显式设置 A15_LIVE_SYNTHETIC=1、A15_API 和 A15_WEB。')
  }
  process.exitCode = await playwright({
    ...baseEnv, A15_OUTPUT: evidence, A15_MODE: mode, A15_API: localUrl('A15_API'),
    A15_WEB: localUrl('A15_WEB'), A15_WIDTH: process.env.A15_WIDTH || '1440',
    A15_BIZ_LABEL: process.env.A15_BIZ_LABEL || 'A15 合成会员业务',
  })
} else if (['mock', 'legacy', 'api'].includes(mode)) {
  const widths = process.env.A15_WIDTH ? [Number(process.env.A15_WIDTH)] : mode === 'mock' ? [1440, 1280, 390] : [1440]
  if (widths.some(width => ![1440, 1280, 390].includes(width))) throw new Error('A15_WIDTH 仅接受 1440、1280 或 390')
  if (![undefined, 'spec-503', 'invalid-design'].includes(process.env.A15_FAULT)) throw new Error('未知 A15_FAULT')
  if (process.env.A15_FAULT && mode !== 'api') throw new Error('故障注入请用 test:api')
  for (const width of widths) {
    if (await localRun(width)) process.exitCode = 1
  }
} else {
  throw new Error('使用 mock、live、legacy 或 api 配置')
}
