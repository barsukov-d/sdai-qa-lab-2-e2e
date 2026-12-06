import { readFileSync } from 'node:fs'
import { test, expect } from '@playwright/test'

test.skip(!process.env.SDAI_BASE_URL, 'no running build: SDAI_BASE_URL не задан')

// Код продукта тестам недоступен: этот репозиторий содержит только e2e-тесты.
// Если стенд передал путь к продукту (SDAI_PRODUCT_DIR) — берём version из его package.json,
// иначе используем значение '0.1.0', зафиксированное в контракте задачи.
const expectedVersion = process.env.SDAI_PRODUCT_DIR
  ? JSON.parse(readFileSync(`${process.env.SDAI_PRODUCT_DIR}/package.json`, 'utf8')).version
  : '0.1.0'

test('[AC-1] GET /api/version → 200, name "sdai-qa-lab", version из package.json', async ({ request }) => {
  const res = await request.get('/api/version')
  expect(res.status()).toBe(200)
  expect(res.headers()['content-type']).toContain('application/json')
  const body = await res.json()
  expect(body.name).toBe('sdai-qa-lab')
  expect(body.version).toBe(expectedVersion)
})
