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

async function createNote(request, text) {
  const res = await request.post('/api/notes', { data: { text } })
  expect(res.status()).toBe(201)
  return res.json()
}

const SEARCH_EMPTY = { error: 'Укажите текст для поиска (q)' }
const SEARCH_TOO_LONG = { error: 'Текст для поиска длиннее 50 знаков' }
const LIMIT_ERROR = { error: 'limit — целое число от 1 до 20' }

test.beforeEach(async ({ request }) => {
  await clearNotes(request)
})

test.afterAll(async ({ request }) => {
  await clearNotes(request)
})

test('[AC-1] поиск по подстроке не зависит от регистра', async ({ request }) => {
  const note = await createNote(request, 'Купить Молоко')
  for (const q of ['молоко', 'МОЛОКО', 'оло']) {
    const res = await request.get('/api/notes/search', { params: { q } })
    expect(res.status(), `q=${q}`).toBe(200)
    const body = await res.json()
    expect(Array.isArray(body)).toBe(true)
    const found = body.find((n) => n.id === note.id)
    expect(found, `q=${q}`).toBeTruthy()
    expect(found.text).toBe('Купить Молоко')
  }
})

test('[AC-2] найдены и выполненные заметки, порядок создания, полный набор полей', async ({ request }) => {
  const a = await createNote(request, 'молоко и хлеб')
  await createNote(request, 'сыр')
  const c = await createNote(request, 'Молочный коктейль')
  const patch = await request.patch(`/api/notes/${c.id}`, { data: { done: true } })
  expect(patch.status()).toBe(200)

  const res = await request.get('/api/notes/search', { params: { q: 'мол' } })
  expect(res.status()).toBe(200)
  const body = await res.json()
  expect(body.map((n) => n.id)).toStrictEqual([a.id, c.id])
  for (const n of body) {
    for (const field of ['id', 'text', 'priority', 'done', 'labels', 'due', 'createdAt']) {
      expect(n).toHaveProperty(field)
    }
  }
})

test('[AC-3] ничего не найдено → пустой массив', async ({ request }) => {
  await createNote(request, 'сыр')
  const res = await request.get('/api/notes/search', { params: { q: 'ананас' } })
  expect(res.status()).toBe(200)
  expect(await res.json()).toStrictEqual([])
})

test('[AC-4] поиск без параметра q → 400', async ({ request }) => {
  const res = await request.get('/api/notes/search')
  expect(res.status()).toBe(400)
  expect(await res.json()).toStrictEqual(SEARCH_EMPTY)
})

test('[AC-5] поиск с пустым q → 400', async ({ request }) => {
  const res = await request.get('/api/notes/search?q=')
  expect(res.status()).toBe(400)
  expect(await res.json()).toStrictEqual(SEARCH_EMPTY)
})

test('[AC-6] q длиннее 50 знаков → 400, ровно 50 → 200', async ({ request }) => {
  const tooLong = await request.get(`/api/notes/search?q=${encodeURIComponent('а'.repeat(51))}`)
  expect(tooLong.status()).toBe(400)
  expect(await tooLong.json()).toStrictEqual(SEARCH_TOO_LONG)

  const ok = await request.get(`/api/notes/search?q=${encodeURIComponent('а'.repeat(50))}`)
  expect(ok.status()).toBe(200)
  expect(Array.isArray(await ok.json())).toBe(true)
})

test('[AC-7] GET /api/notes/words считает слова и заметки', async ({ request }) => {
  await createNote(request, 'раз два три')
  await createNote(request, 'четыре')
  const res = await request.get('/api/notes/words')
  expect(res.status()).toBe(200)
  expect(res.headers()['content-type']).toContain('application/json')
  expect(await res.json()).toStrictEqual({ words: 4, notes: 2 })
})

test('[AC-8] знаки препинания и дефис не создают лишних слов', async ({ request }) => {
  await createNote(request, 'привет, мир! как-то так')
  const res = await request.get('/api/notes/words')
  expect(res.status()).toBe(200)
  expect(await res.json()).toStrictEqual({ words: 4, notes: 1 })
})

test('[AC-9] пустой сервер: words → {words:0,notes:0}', async ({ request }) => {
  const res = await request.get('/api/notes/words')
  expect(res.status()).toBe(200)
  expect(await res.json()).toStrictEqual({ words: 0, notes: 0 })
})

test('[AC-10] top-words по умолчанию отдаёт 5 элементов {word,count}', async ({ request }) => {
  await createNote(request, 'а б в г д е ж')
  const res = await request.get('/api/notes/top-words')
  expect(res.status()).toBe(200)
  const body = await res.json()
  expect(body).toHaveLength(5)
  for (const item of body) {
    expect(Object.keys(item).sort()).toStrictEqual(['count', 'word'])
    expect(typeof item.word).toBe('string')
    expect(typeof item.count).toBe('number')
  }
})

test('[AC-11] top-words не зависит от регистра и отдаёт слово в нижнем регистре', async ({ request }) => {
  await createNote(request, 'Дом дом')
  await createNote(request, 'ДОМ сад')
  const res = await request.get('/api/notes/top-words')
  expect(res.status()).toBe(200)
  const body = await res.json()
  expect(body[0]).toStrictEqual({ word: 'дом', count: 3 })
  const words = body.map((i) => i.word)
  expect(words).not.toContain('Дом')
  expect(words).not.toContain('ДОМ')
})

test('[AC-12] top-words отсортирован по убыванию count', async ({ request }) => {
  await createNote(request, 'кот кот кот пёс пёс мышь')
  const res = await request.get('/api/notes/top-words')
  expect(res.status()).toBe(200)
  expect(await res.json()).toStrictEqual([
    { word: 'кот', count: 3 },
    { word: 'пёс', count: 2 },
    { word: 'мышь', count: 1 },
  ])

  // Тот же набор слов в обратном порядке: порядок вставки не должен влиять на результат.
  await clearNotes(request)
  await createNote(request, 'мышь пёс кот пёс кот кот')
  const shuffled = await request.get('/api/notes/top-words')
  expect(shuffled.status()).toBe(200)
  expect(await shuffled.json()).toStrictEqual([
    { word: 'кот', count: 3 },
    { word: 'пёс', count: 2 },
    { word: 'мышь', count: 1 },
  ])
})

test('[AC-13] при равном count слова по алфавиту', async ({ request }) => {
  await createNote(request, 'яблоко груша банан груша яблоко банан')
  const res = await request.get('/api/notes/top-words')
  expect(res.status()).toBe(200)
  const body = await res.json()
  expect(body.map((i) => i.word)).toStrictEqual(['банан', 'груша', 'яблоко'])
  for (const item of body) expect(item.count).toBe(2)
})

test('[AC-14] limit ограничивает длину ответа; слов меньше limit — отдаются все', async ({ request }) => {
  const text = Array.from({ length: 25 }, (_, i) => `с${i + 1}`).join(' ')
  await createNote(request, text)
  for (const limit of [1, 3, 20]) {
    const res = await request.get('/api/notes/top-words', { params: { limit: String(limit) } })
    expect(res.status(), `limit=${limit}`).toBe(200)
    expect(await res.json(), `limit=${limit}`).toHaveLength(limit)
  }

  await clearNotes(request)
  await createNote(request, 'а б')
  const res = await request.get('/api/notes/top-words', { params: { limit: '10' } })
  expect(res.status()).toBe(200)
  expect(await res.json()).toHaveLength(2)
})

test('[AC-15] limit вне диапазона 1..20 → 400', async ({ request }) => {
  for (const limit of ['0', '21']) {
    const res = await request.get('/api/notes/top-words', { params: { limit } })
    expect(res.status(), `limit=${limit}`).toBe(400)
    expect(await res.json()).toStrictEqual(LIMIT_ERROR)
  }
})

test('[AC-16] limit не целое число или пустой → 400', async ({ request }) => {
  for (const limit of ['abc', '2.5', '-1']) {
    const res = await request.get('/api/notes/top-words', { params: { limit } })
    expect(res.status(), `limit=${limit}`).toBe(400)
    expect(await res.json()).toStrictEqual(LIMIT_ERROR)
  }
  const empty = await request.get('/api/notes/top-words?limit=')
  expect(empty.status(), 'limit=<пусто>').toBe(400)
  expect(await empty.json()).toStrictEqual(LIMIT_ERROR)
})

test('[AC-17] пустой сервер: top-words → []', async ({ request }) => {
  const res = await request.get('/api/notes/top-words')
  expect(res.status()).toBe(200)
  expect(await res.json()).toStrictEqual([])
})

test('[AC-18] прежние маршруты работают как раньше', async ({ request }) => {
  const before = await request.get('/api/notes/count')
  expect(before.status()).toBe(200)
  const n = (await before.json()).count

  const longest = await request.get('/api/notes/longest')
  expect(longest.status()).toBe(200)

  const list = await request.get('/api/notes')
  expect(list.status()).toBe(200)
  expect(Array.isArray(await list.json())).toBe(true)

  await createNote(request, 'регрессия')
  const after = await request.get('/api/notes/count')
  expect(after.status()).toBe(200)
  expect((await after.json()).count).toBe(n + 1)

  const longestAfter = await request.get('/api/notes/longest')
  expect(longestAfter.status()).toBe(200)
  expect(await longestAfter.json()).toStrictEqual({ text: 'регрессия', length: 9 })
})
