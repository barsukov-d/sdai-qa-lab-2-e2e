import { test, expect } from '@playwright/test'

test.describe.configure({ mode: 'serial' })
test.skip(!process.env.SDAI_BASE_URL, 'no running build: SDAI_BASE_URL не задан')

// Эмуляция нового экземпляра createApp(): сервер без заметок.
async function clearNotes(request) {
  const list = await request.get('/api/notes')
  expect(list.status()).toBe(200)
  const notes = await list.json()
  expect(Array.isArray(notes)).toBe(true)
  for (const note of notes) {
    const del = await request.delete(`/api/notes/${note.id}`)
    expect(del.status()).toBe(204)
  }
  const after = await request.get('/api/notes')
  expect(await after.json()).toEqual([])
}

test.beforeEach(async ({ request }) => {
  await clearNotes(request)
})

test.afterAll(async ({ request }) => {
  await clearNotes(request)
})

test('[AC-1] пустой сервер: GET /api/notes/longest → 200, JSON {text:null,length:0}', async ({ request }) => {
  const res = await request.get('/api/notes/longest')
  expect(res.status()).toBe(200)
  expect(res.headers()['content-type']).toContain('application/json')
  expect(await res.json()).toStrictEqual({ text: null, length: 0 })
})

test('[AC-2] самая длинная заметка из 200 знаков возвращается с length 200', async ({ request }) => {
  const short = await request.post('/api/notes', { data: { text: 'коротко' } })
  expect(short.status()).toBe(201)
  const long = 'а'.repeat(200)
  const created = await request.post('/api/notes', { data: { text: long } })
  expect(created.status()).toBe(201)

  const res = await request.get('/api/notes/longest')
  expect(res.status()).toBe(200)
  const body = await res.json()
  expect(body.text).toBe(long)
  expect(body.length).toBe(200)
})

test('[AC-3] при равной длине возвращается заметка, созданная раньше', async ({ request }) => {
  for (const text of ['а'.repeat(50), 'б'.repeat(50), 'в'.repeat(10)]) {
    const created = await request.post('/api/notes', { data: { text } })
    expect(created.status()).toBe(201)
  }

  const res = await request.get('/api/notes/longest')
  expect(res.status()).toBe(200)
  const body = await res.json()
  expect(body.text).toBe('а'.repeat(50))
  expect(body.length).toBe(50)
})
