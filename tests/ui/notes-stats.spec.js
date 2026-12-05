import { test, expect } from '@playwright/test'

test.describe.configure({ mode: 'serial' })
test.skip(!process.env.SDAI_BASE_URL, 'no running build: SDAI_BASE_URL не задан')

const line = (total, done, overdue) => `Всего: ${total} · Выполнено: ${done} · Просрочено: ${overdue}`

// Эмуляция свежего сервера: удаляем все заметки.
async function clearNotes(request) {
  const notes = await (await request.get('/api/notes')).json()
  for (const note of notes) {
    const del = await request.delete(`/api/notes/${note.id}`)
    expect(del.status()).toBe(204)
  }
}

async function create(request, data) {
  const res = await request.post('/api/notes', { data })
  expect(res.status()).toBe(201)
  return res.json()
}

test.beforeEach(async ({ request }) => { await clearNotes(request) })
test.afterAll(async ({ request }) => { await clearNotes(request) })

test('[AC-19] пустой сервер: #stats после #list показывает «Всего: 0 · Выполнено: 0 · Просрочено: 0»', async ({ page }) => {
  await page.goto('./')
  const stats = page.locator('#stats')
  await expect(stats).toBeVisible()
  await expect(stats).toHaveText(line(0, 0, 0))
  const after = await page.evaluate(() => {
    const list = document.getElementById('list')
    const st = document.getElementById('stats')
    if (!list || !st) return false
    return Boolean(list.compareDocumentPosition(st) & Node.DOCUMENT_POSITION_FOLLOWING)
  })
  expect(after).toBe(true)
})

test('[AC-20] после добавления заметки через форму #stats обновляется без перезагрузки', async ({ page }) => {
  await page.goto('./')
  const stats = page.locator('#stats')
  await expect(stats).toHaveText(line(0, 0, 0))
  await page.evaluate(() => { window.__noReload = 1 })
  await page.fill('#text', `ac20 ${Date.now()}`)
  await page.getByRole('button', { name: 'Добавить' }).click()
  await expect(stats).toHaveText(line(1, 0, 0))
  expect(await page.evaluate(() => window.__noReload)).toBe(1)
})

test('[AC-21] после отметки галочкой #stats обновляет «Выполнено» и «Просрочено»', async ({ page, request }) => {
  const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10)
  await create(request, { text: 'ac21 просрочена', due: yesterday })
  await page.goto('./')
  const stats = page.locator('#stats')
  await expect(stats).toHaveText(line(1, 0, 1))
  await page.evaluate(() => { window.__noReload = 1 })
  await page.locator('#list li').filter({ hasText: 'ac21 просрочена' }).getByRole('checkbox').click()
  await expect(stats).toHaveText(line(1, 1, 0))
  expect(await page.evaluate(() => window.__noReload)).toBe(1)
})

test('[AC-22] метки заметки показаны значками span.label, у заметки без меток значков нет', async ({ page, request }) => {
  await create(request, { text: 'с метками', labels: ['дом', 'срочно'] })
  await create(request, { text: 'без меток' })
  await page.goto('./')
  const withLabels = page.locator('#list li').filter({ hasText: 'с метками' })
  const without = page.locator('#list li').filter({ hasText: 'без меток' })
  await expect(withLabels).toHaveCount(1)
  await expect(without).toHaveCount(1)
  await expect(withLabels.locator('span.label')).toHaveText(['дом', 'срочно'])
  await expect(without.locator('span.label')).toHaveCount(0)
})
