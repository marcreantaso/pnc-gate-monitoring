import { test, expect } from '@playwright/test'

test('visits the app root url and renders PnCGA login', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByText('PnCGA')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Sign In' })).toBeVisible()
})
