import { defineConfig, devices } from '@playwright/test'

const port = 4331
const siteUrl = `http://127.0.0.1:${port}`
// Its own database, so the tests see only the sample guides and the real one is left alone
const database = './data/e2e.db'

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL: siteUrl, trace: 'retain-on-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    // A fresh database with the sample guides, then the Node build of the site. Its own output folder, so test data never ends up in dist/
    command: [
      `rm -f ${database} ${database}-wal ${database}-shm`,
      'npm run db:migrate',
      'npm run db:seed',
      'npx astro build --outDir dist-e2e',
      `npx astro preview --outDir dist-e2e --host 127.0.0.1 --port ${port} --ignore-lock`
    ].join(' && '),
    url: siteUrl,
    // These override .env
    env: {
      DATABASE_URL: database,
      DEPLOY_TARGET: '',
      SITE_URL: siteUrl,
      NOTION_TOKEN: '',
      NOTION_DATABASE_ID: '',
      WEBHOOK_SECRET: '',
      // Keeps preview in the foreground, where Playwright can stop it. Without this, Astro moves it to the background when an
      // AI agent runs the tests.
      ASTRO_PREVIEW_BACKGROUND: '1'
    },
    reuseExistingServer: false,
    timeout: 120_000
  }
})
