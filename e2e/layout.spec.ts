import { test, expect, open, expectNoSidewaysScrolling } from './fixtures'

test('keeps the chosen theme after a reload', async ({ page }) => {
  // Arrange
  await page.emulateMedia({ colorScheme: 'light' })
  await open(page, '/')

  // Act
  await page.getByRole('button', { name: 'Switch to dark mode' }).click()
  await page.reload()

  // Assert
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await expect(page.getByRole('button', { name: 'Switch to light mode' })).toBeVisible()
})

test('fits a phone screen without sideways scrolling', async ({ page }) => {
  await expectNoSidewaysScrolling(page, '/')
})
