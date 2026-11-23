import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './e2e',
  timeout: 100_000,
  use: {
    baseURL: process.env.COVIA_WEB_ORIGIN || 'http://127.0.0.1:3000',
    channel: process.env.PLAYWRIGHT_CHROMIUM_CHANNEL || undefined,
  },
  workers: 1,
})
