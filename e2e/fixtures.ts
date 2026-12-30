import { test as base, expect, type Page } from '@playwright/test'
import seed from '../src/db/seed.json' with { type: 'json' }

export { expect, seed }

export const guide = 'Ubuntu 26.04 - VPS Hardening'
export const guidePath = '/ubuntu-26-04-vps-hardening/'

export const test = base.extend({
  // Nothing outside this machine is loaded (the web fonts), so the tests do not depend on the network
  page: async ({ page }, use) => {
    await page.route(
      (url) => url.hostname !== '127.0.0.1',
      (route) => route.abort()
    )
    await use(page)
  }
})

// Svelte components only respond once hydrated, which Astro marks by dropping the island's "ssr" attribute
export const waitForHydration = (page: Page) => expect(page.locator('astro-island[ssr]')).toHaveCount(0)

export const open = async (page: Page, path: string) => {
  await page.goto(path)
  await waitForHydration(page)
}

export const expectNoSidewaysScrolling = async (page: Page, path: string) => {
  await page.setViewportSize({ width: 375, height: 800 })
  await open(page, path)
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(overflow).toBeLessThanOrEqual(0)
}
