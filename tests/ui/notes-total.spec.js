import { test, expect } from '@playwright/test'

test.describe.configure({ mode: 'serial' })
test.skip(!process.env.SDAI_BASE_URL, 'no running build: SDAI_BASE_URL не задан')

test('[AC-2] строка «Всего заметок: N» под списком растёт после добавления', async ({ page }) => {
  await page.goto('./')
  const total = page.locator('#total')
  await expect(total).toBeVisible()
  await expect(total).toHaveText(/^Всего заметок: \d+$/)

  const totalIsAfterList = await page.evaluate(() => {
    const list = document.getElementById('list')
    const tot = document.getElementById('total')
    if (!list || !tot) return false
    return Boolean(list.compareDocumentPosition(tot) & Node.DOCUMENT_POSITION_FOLLOWING)
  })
  expect(totalIsAfterList).toBe(true)

  const n = Number((await total.textContent()).match(/\d+/)[0])

  await page.evaluate(() => { window.__noReload = 1 })
  await page.fill('#text', `ac2 ${Date.now()}`)
  await page.getByRole('button', { name: 'Добавить' }).click()

  await expect(total).toHaveText(`Всего заметок: ${n + 1}`)
  expect(await page.evaluate(() => window.__noReload)).toBe(1)
})
