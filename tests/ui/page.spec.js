import { test, expect } from '@playwright/test'

test('заголовок страницы — «Мои заметки»', async ({ page }) => {
  await page.goto('./')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Мои заметки')
})
