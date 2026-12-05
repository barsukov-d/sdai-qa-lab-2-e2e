import { test, expect } from '@playwright/test'

test.describe.configure({ mode: 'serial' })
test.skip(!process.env.SDAI_BASE_URL, 'no running build: SDAI_BASE_URL не задан')

const FORMAT_ERR = 'Срок — дата в формате YYYY-MM-DD'

// Эмуляция свежего сервера: удаляем все заметки.
async function clearNotes(request) {
  const notes = await (await request.get('/api/notes')).json()
  for (const note of notes) {
    const del = await request.delete(`/api/notes/${note.id}`)
    expect(del.status()).toBe(204)
  }
  expect(await (await request.get('/api/notes')).json()).toEqual([])
}

async function create(request, data) {
  const res = await request.post('/api/notes', { data: { text: `n ${Math.random()}`, ...data } })
  expect(res.status()).toBe(201)
  return res.json()
}

async function setDone(request, id) {
  const res = await request.patch(`/api/notes/${id}`, { data: { done: true } })
  expect(res.status()).toBe(200)
}

async function count(request) {
  return (await (await request.get('/api/notes/count')).json()).count
}

function utcDay(offset) {
  return new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10)
}

const ids = async (res) => {
  expect(res.status()).toBe(200)
  return (await res.json()).map((n) => n.id).sort((a, b) => a - b)
}

test.beforeEach(async ({ request }) => { await clearNotes(request) })
test.afterAll(async ({ request }) => { await clearNotes(request) })

test('[AC-1] POST с labels ["дом","срочно"] → 201, labels сохраняются и видны в GET по id', async ({ request }) => {
  const res = await request.post('/api/notes', { data: { text: 'ac1', labels: ['дом', 'срочно'] } })
  expect(res.status()).toBe(201)
  const body = await res.json()
  expect(body.labels).toStrictEqual(['дом', 'срочно'])
  const got = await request.get(`/api/notes/${body.id}`)
  expect(got.status()).toBe(200)
  expect((await got.json()).labels).toStrictEqual(['дом', 'срочно'])
})

test('[AC-2] заметка без labels и due → labels = [] и due = null', async ({ request }) => {
  const res = await request.post('/api/notes', { data: { text: 'x' } })
  expect(res.status()).toBe(201)
  const body = await res.json()
  expect(body.labels).toStrictEqual([])
  expect(body.due).toBeNull()
})

test('[AC-3] labels не массив строк → 400 «Метки — массив строк», заметка не создана', async ({ request }) => {
  const n = await count(request)
  for (const labels of ['дом', [1]]) {
    const res = await request.post('/api/notes', { data: { text: 'ac3', labels } })
    expect(res.status()).toBe(400)
    expect((await res.json()).error).toBe('Метки — массив строк')
  }
  expect(await count(request)).toBe(n)
})

test('[AC-4] 6 меток → 400 «Не больше 5 меток», 5 меток → 201', async ({ request }) => {
  const six = ['a', 'b', 'c', 'd', 'e', 'f']
  const bad = await request.post('/api/notes', { data: { text: 'ac4', labels: six } })
  expect(bad.status()).toBe(400)
  expect((await bad.json()).error).toBe('Не больше 5 меток')
  const ok = await request.post('/api/notes', { data: { text: 'ac4', labels: six.slice(0, 5) } })
  expect(ok.status()).toBe(201)
})

test('[AC-5] метка из 0 или 21 знака → 400, из 1 и 20 знаков — принимается', async ({ request }) => {
  for (const labels of [[''], ['а'.repeat(21)]]) {
    const res = await request.post('/api/notes', { data: { text: 'ac5', labels } })
    expect(res.status()).toBe(400)
    expect((await res.json()).error).toBe('Метка — от 1 до 20 знаков')
  }
  const ok = await request.post('/api/notes', { data: { text: 'ac5', labels: ['а', 'б'.repeat(20)] } })
  expect(ok.status()).toBe(201)
  expect((await ok.json()).labels).toStrictEqual(['а', 'б'.repeat(20)])
})

test('[AC-6] повторяющиеся метки → 400 «Метки не должны повторяться»', async ({ request }) => {
  const res = await request.post('/api/notes', { data: { text: 'ac6', labels: ['дом', 'дом'] } })
  expect(res.status()).toBe(400)
  expect((await res.json()).error).toBe('Метки не должны повторяться')
})

test('[AC-7] ?label=X возвращает только заметки с меткой X, неизвестная метка → []', async ({ request }) => {
  const a = await create(request, { labels: ['дом'] })
  await create(request, { labels: ['работа'] })
  const c = await create(request, { labels: ['дом', 'работа'] })
  expect(await ids(await request.get('/api/notes', { params: { label: 'дом' } }))).toStrictEqual([a.id, c.id].sort((x, y) => x - y))
  const none = await request.get('/api/notes', { params: { label: 'нет' } })
  expect(none.status()).toBe(200)
  expect(await none.json()).toStrictEqual([])
})

test('[AC-8] GET /api/labels: [] без заметок, затем [{label,count}] по убыванию count и по label', async ({ request }) => {
  const empty = await request.get('/api/labels')
  expect(empty.status()).toBe(200)
  expect(await empty.json()).toStrictEqual([])
  for (const labels of [['дом'], ['дом', 'работа'], ['дом', 'авто'], ['работа']]) await create(request, { labels })
  const res = await request.get('/api/labels')
  expect(res.status()).toBe(200)
  expect(await res.json()).toStrictEqual([
    { label: 'дом', count: 3 },
    { label: 'работа', count: 2 },
    { label: 'авто', count: 1 },
  ])
  // При равенстве count — по label по возрастанию: «авто» догоняет «работа» и встаёт перед ней.
  await create(request, { labels: ['авто'] })
  expect(await (await request.get('/api/labels')).json()).toStrictEqual([
    { label: 'дом', count: 3 },
    { label: 'авто', count: 2 },
    { label: 'работа', count: 2 },
  ])
})

test('[AC-9] POST с due "2026-12-31" → 201, due сохраняется и виден в GET по id', async ({ request }) => {
  const res = await request.post('/api/notes', { data: { text: 'ac9', due: '2026-12-31' } })
  expect(res.status()).toBe(201)
  const body = await res.json()
  expect(body.due).toBe('2026-12-31')
  const got = await request.get(`/api/notes/${body.id}`)
  expect(got.status()).toBe(200)
  expect((await got.json()).due).toBe('2026-12-31')
})

test('[AC-10] неверный due в POST → 400 с текстом про формат, заметка не создана', async ({ request }) => {
  const n = await count(request)
  for (const due of ['31.12.2026', '2026-2-1', '2026-02-30', 20261231]) {
    const res = await request.post('/api/notes', { data: { text: 'ac10', due } })
    expect(res.status(), `due=${due}`).toBe(400)
    expect((await res.json()).error).toBe(FORMAT_ERR)
  }
  expect(await count(request)).toBe(n)
})

async function seedDue(request) {
  const n10 = await create(request, { due: '2026-01-10' })
  const n20 = await create(request, { due: '2026-01-20' })
  const n30 = await create(request, { due: '2026-01-30' })
  await create(request, {})
  return { n10, n20, n30 }
}

test('[AC-11] ?due_before=D → только заметки со сроком строго раньше D, без срока не попадают', async ({ request }) => {
  const { n10 } = await seedDue(request)
  expect(await ids(await request.get('/api/notes', { params: { due_before: '2026-01-20' } }))).toStrictEqual([n10.id])
})

test('[AC-12] ?due_after=D → только заметки со сроком строго позже D, без срока не попадают', async ({ request }) => {
  const { n30 } = await seedDue(request)
  expect(await ids(await request.get('/api/notes', { params: { due_after: '2026-01-20' } }))).toStrictEqual([n30.id])
})

test('[AC-13] неверная дата в due_before / due_after → 400 с текстом про формат', async ({ request }) => {
  for (const params of [{ due_before: 'завтра' }, { due_after: '2026-13-01' }]) {
    const res = await request.get('/api/notes', { params })
    expect(res.status()).toBe(400)
    expect((await res.json()).error).toBe(FORMAT_ERR)
  }
})

test('[AC-14] PATCH /api/notes/:id/due: 200 и новый due; неверная дата → 400; чужой id → 404', async ({ request }) => {
  const note = await create(request, {})
  const res = await request.patch(`/api/notes/${note.id}/due`, { data: { due: '2027-01-15' } })
  expect(res.status()).toBe(200)
  expect((await res.json()).due).toBe('2027-01-15')
  expect((await (await request.get(`/api/notes/${note.id}`)).json()).due).toBe('2027-01-15')

  const bad = await request.patch(`/api/notes/${note.id}/due`, { data: { due: '15.01.2027' } })
  expect(bad.status()).toBe(400)
  expect((await bad.json()).error).toBe(FORMAT_ERR)
  expect((await (await request.get(`/api/notes/${note.id}`)).json()).due).toBe('2027-01-15')

  const missing = await request.patch('/api/notes/99999/due', { data: { due: '2027-01-15' } })
  expect(missing.status()).toBe(404)
})

test('[AC-15] DELETE /api/notes/:id/due → 200 и due = null; чужой id → 404', async ({ request }) => {
  const note = await create(request, { due: '2026-12-31' })
  const res = await request.delete(`/api/notes/${note.id}/due`)
  expect(res.status()).toBe(200)
  expect((await res.json()).due).toBeNull()
  expect((await (await request.get(`/api/notes/${note.id}`)).json()).due).toBeNull()
  const missing = await request.delete('/api/notes/99999/due')
  expect(missing.status()).toBe(404)
})

test('[AC-16] GET /api/stats → ровно {total, done, withDue, overdue, labels} с верными значениями', async ({ request }) => {
  await create(request, { labels: ['дом'], due: utcDay(-1) })
  await create(request, { labels: ['дом', 'работа'], due: utcDay(1) })
  const c = await create(request, {})
  await setDone(request, c.id)
  const d = await create(request, { labels: ['авто'], due: utcDay(-2) })
  await setDone(request, d.id)
  const res = await request.get('/api/stats')
  expect(res.status()).toBe(200)
  expect(await res.json()).toStrictEqual({ total: 4, done: 2, withDue: 3, overdue: 1, labels: 3 })
})

test('[AC-17] overdue: срок «сегодня» и выполненные не считаются, невыполненная со вчерашним — считается', async ({ request }) => {
  await create(request, { due: utcDay(0) })
  const y = await create(request, { due: utcDay(-1) })
  await setDone(request, y.id)
  expect((await (await request.get('/api/stats')).json()).overdue).toBe(0)
  await create(request, { due: utcDay(-1) })
  expect((await (await request.get('/api/stats')).json()).overdue).toBe(1)
})

test('[AC-18] фильтры label, due_before, due_after и done работают вместе', async ({ request }) => {
  const a = await create(request, { labels: ['дом'], due: '2026-01-15' })
  const b = await create(request, { labels: ['дом'], due: '2026-01-15' })
  await setDone(request, b.id)
  await create(request, { labels: ['работа'], due: '2026-01-15' })
  await create(request, { labels: ['дом'], due: '2026-02-15' })
  await create(request, { labels: ['дом'] })
  const res = await request.get('/api/notes', {
    params: { label: 'дом', due_after: '2026-01-01', due_before: '2026-02-01', done: 'false' },
  })
  expect(await ids(res)).toStrictEqual([a.id])
})
