import { test, expect } from '@playwright/test'

test('сервис отвечает на /api/health', async ({ request }) => {
  const res = await request.get('/api/health')
  expect(res.status()).toBe(200)
})

test('созданная заметка видна в списке API', async ({ request }) => {
  const text = `e2e ${Date.now()}`
  const created = await request.post('/api/notes', { data: { text } })
  expect(created.ok()).toBeTruthy()
  const list = await (await request.get('/api/notes')).json()
  expect(JSON.stringify(list)).toContain(text)
})
