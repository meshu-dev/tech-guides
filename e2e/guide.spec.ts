import { test, expect, guidePath, open, expectNoSidewaysScrolling } from './fixtures'

test('copies a command', async ({ page, context }) => {
  // Arrange
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await open(page, guidePath)
  const copy = page.getByRole('article').getByRole('button', { name: 'Copy' }).first()

  // Act
  await copy.click()

  // Assert
  await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('adduser deploy')
})

test('fits a phone screen without sideways scrolling', async ({ page }) => {
  await expectNoSidewaysScrolling(page, guidePath)
})
