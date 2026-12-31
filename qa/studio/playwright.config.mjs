import { defineConfig } from '@playwright/test'

const width = Number(process.env.A15_WIDTH || 1440)
export default defineConfig({
  testDir: '.',
  testMatch: process.env.A15_MODE === 'api' ? 'runtime.spec.mjs' : 'core.spec.mjs',
  timeout: 360_000,
  expect: { timeout: 12_000 },
  workers: 1,
  retries: 0,
  reporter: [['list'], ['json', { outputFile: process.env.A15_OUTPUT + '/result.json' }]],
  outputDir: process.env.A15_OUTPUT + '/browser',
  use: {
    baseURL: process.env.A15_WEB,
    browserName: 'chromium',
    actionTimeout: 15_000,
    navigationTimeout: 30_000,
    viewport: { width, height: { 390: 844, 1280: 800, 1440: 900 }[width] },
    trace: process.env.A15_MODE === 'live' ? 'off' : 'retain-on-failure',
    screenshot: process.env.A15_MODE === 'live' ? 'off' : 'only-on-failure',
  },
})
