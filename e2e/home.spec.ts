import { test, expect, seed, guide, guidePath, open } from './fixtures'
import type { Page } from '@playwright/test'

const guideLinks = (page: Page) => page.getByRole('main').getByRole('link')

test('lists every guide', async ({ page }) => {
  // Act
  await open(page, '/')

  // Assert
  await expect(page).toHaveTitle('Tech Guides')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('All guides')
  await expect(guideLinks(page)).toHaveCount(seed.posts.length)
})

test('filters the guides by category', async ({ page }) => {
  // Arrange
  await open(page, '/')
  const categories = page.getByRole('navigation', { name: 'Categories' })

  // Act
  await categories.getByRole('link', { name: 'Dev' }).click()

  // Assert
  await expect(page).toHaveURL('/#Dev')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Dev guides')
  await expect(guideLinks(page)).toHaveCount(seed.posts.filter((post) => post.category === 'Dev').length)

  // Act
  await categories.getByRole('link', { name: 'All' }).click()

  // Assert
  await expect(guideLinks(page)).toHaveCount(seed.posts.length)
})

test('searches the guides', async ({ page }) => {
  // Arrange
  await open(page, '/')
  const search = page.getByRole('searchbox', { name: 'Search guides' })

  // Act
  await search.fill('hardening')

  // Assert
  await expect(guideLinks(page)).toHaveCount(1)
  await expect(guideLinks(page)).toContainText(guide)

  // Act
  await search.fill('nothing like this')

  // Assert
  await expect(page.getByText('No guide matches that search.')).toBeVisible()
})

test('opens a guide from the list', async ({ page }) => {
  // Arrange
  await open(page, '/')

  // Act
  await page.getByRole('link', { name: guide }).click()

  // Assert
  await expect(page).toHaveURL(guidePath)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(guide)
  await expect(page.getByRole('article').getByRole('button', { name: 'Copy' }).first()).toBeVisible()
})
