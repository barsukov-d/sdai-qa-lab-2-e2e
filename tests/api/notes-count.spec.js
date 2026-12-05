import { test, expect } from '@playwright/test'

test.describe.configure({ mode: 'serial' })
test.skip(!process.env.SDAI_BASE_URL, 'no running build: SDAI_BASE_URL не задан')

test('[AC-1] GET /api/notes/count отвечает {count:N}, после POST — N+1', async ({ request }) => {
  const before = await request.get('/api/notes/count')
  expect(before.status()).toBe(200)
  const body = await before.json()
  expect(typeof body.count).toBe('number')
  expect(Number.isInteger(body.count)).toBe(true)
  const n = body.count

  const created = await request.post('/api/notes', { data: { text: `ac1 ${Date.now()}` } })
  expect(created.status()).toBe(201)

  const after = await request.get('/api/notes/count')
  expect(after.status()).toBe(200)
  expect((await after.json()).count).toBe(n + 1)
})
