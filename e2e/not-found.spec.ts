import { test, expect } from './fixtures'

test('says when there is no guide at an address', async ({ page }) => {
  // Act
  const response = await page.goto('/no-such-guide/')

  // Assert
  expect(response?.status()).toBe(404)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Page not found')
})
