import { defineConfig, devices } from '@playwright/test'

const port = Number(process.env.PLAYWRIGHT_PORT ?? 4173)
const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? `http://127.0.0.1:${port}`

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: [['list']],
  use: {
    baseURL,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  webServer: process.env.PLAYWRIGHT_BASE_URL
    ? undefined
    : [
        {
          command:
            'mkdir -p data && rm -f data/e2e.db data/e2e.db-journal data/e2e.db-wal data/e2e.db-shm && DATABASE_URL="file:../data/e2e.db" npm run db:migrate && DATABASE_URL="file:../data/e2e.db" tsx server/index.ts',
          url: 'http://127.0.0.1:8787/api/health',
          reuseExistingServer: false,
          timeout: 120_000,
        },
        {
          command: `npm run build && npm run preview -- --host 127.0.0.1 --port ${port}`,
          url: baseURL,
          reuseExistingServer: false,
          timeout: 180_000,
        },
      ],
  projects: [
    {
      name: 'chromium-desktop',
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'chromium-tablet',
      use: { ...devices['iPad landscape'] },
    },
  ],
})
