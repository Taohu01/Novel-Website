// End-to-end API test: starts the real server on a spare port with a throwaway
// data folder, then exercises every route. Run with `npm test`.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { startServer } from './server.js'

// These tests cover accounts, so sign-in is switched on (see open-access.test.js for the default mode).
let BASE
let dataDir
let stopServer

before(async () => {
  ;({ base: BASE, dataDir, stop: stopServer } = await startServer(4199, { REQUIRE_LOGIN: 'true' }))
})

after(() => stopServer())

async function call(method, url, body, token) {
  const res = await fetch(BASE + url, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  })
  const json = res.status === 204 ? null : await res.json()
  return { status: res.status, body: json }
}

const register = async (email) => (await call('POST', '/auth/register', { email, password: 'password123' })).body.token

test('accounts: register, login, wrong password, me', async () => {
  const reg = await call('POST', '/auth/register', { email: 'A@Example.com', password: 'password123' })
  assert.equal(reg.status, 201)
  assert.equal(reg.body.user.email, 'a@example.com')
  assert.equal(reg.body.user.passwordHash, undefined)

  assert.equal((await call('POST', '/auth/register', { email: 'a@example.com', password: 'password123' })).status, 409)
  assert.equal((await call('POST', '/auth/register', { email: 'b@example.com', password: 'short' })).status, 400)
  assert.equal((await call('POST', '/auth/login', { email: 'a@example.com', password: 'nope-nope' })).status, 401)

  const login = await call('POST', '/auth/login', { email: 'a@example.com', password: 'password123' })
  assert.equal(login.status, 200)
  assert.equal((await call('GET', '/auth/me', null, login.body.token)).body.email, 'a@example.com')
  assert.equal((await call('GET', '/novels')).status, 401)

  await call('POST', '/auth/logout', null, login.body.token)
  assert.equal((await call('GET', '/auth/me', null, login.body.token)).status, 401)
})

test('genre must come from the list', async () => {
  const token = await register('genres@example.com')
  const create = (genre) => call('POST', '/novels', { title: 'Genre test', genre }, token)

  assert.equal((await create('fantasy')).body.genre, 'Fantasy')
  assert.equal((await create('')).body.genre, '')
  const bad = await create('Space opera')
  assert.equal(bad.status, 400)
  assert.match(bad.body.error, /Genre/)

  const novel = (await create('Romance')).body
  assert.equal((await call('PATCH', `/novels/${novel.id}`, { genre: 'Not a genre' }, token)).status, 400)
  assert.equal((await call('PATCH', `/novels/${novel.id}`, { genre: 'Horror' }, token)).body.genre, 'Horror')
})

test('novels, chapters, Thai word count, versions, stats', async () => {
  const token = await register('writer@example.com')
  const novel = (await call('POST', '/novels', { title: 'เรื่องแรก', genre: 'Fantasy' }, token)).body
  assert.equal(novel.chapterCount, 0)

  const ch = (await call('POST', `/novels/${novel.id}/chapters`, {}, token)).body
  assert.equal(ch.title, 'Chapter 1')

  const saved = await call('PATCH', `/chapters/${ch.id}`, { content: '<p>ฉันชอบกินข้าวผัด</p><p>hello world</p>' }, token)
  assert.equal(saved.status, 200)
  assert.ok(saved.body.wordCount >= 5, `Thai words should be counted, got ${saved.body.wordCount}`)
  assert.equal(saved.body.content, undefined, 'PATCH response leaves out the content')

  const versions = (await call('GET', `/chapters/${ch.id}/versions`, null, token)).body
  assert.equal(versions.length, 1, 'first save makes an automatic version')

  await call('POST', `/chapters/${ch.id}/versions`, { label: 'Before rewrite' }, token)
  await call('PATCH', `/chapters/${ch.id}`, { content: '<p>rewritten</p>' }, token)
  const list = (await call('GET', `/chapters/${ch.id}/versions`, null, token)).body
  const manual = list.find((v) => v.label === 'Before rewrite')
  const restored = await call('POST', `/chapters/${ch.id}/versions/${manual.id}/restore`, null, token)
  assert.match(restored.body.content, /hello world/)

  const ch2 = (await call('POST', `/novels/${novel.id}/chapters`, { title: 'Two' }, token)).body
  await call('POST', `/novels/${novel.id}/chapters/reorder`, { ids: [ch2.id, ch.id] }, token)
  const ordered = (await call('GET', `/novels/${novel.id}/chapters`, null, token)).body
  assert.deepEqual(ordered.map((c) => c.id), [ch2.id, ch.id])

  const stats = (await call('GET', '/stats', null, token)).body
  assert.ok(stats.today > 0)
  assert.equal(stats.streak, 1)
  assert.equal(stats.history.length, 30)
  assert.equal(stats.recentChapters.length, 2)
  // desk + bookshelf
  assert.equal(stats.monthWords, stats.today)
  assert.equal(stats.lifetimeWords, stats.today)
  assert.equal(stats.novels.length, 1)
  assert.equal(stats.novels[0].chapterCount, 2)
  assert.ok(stats.novels[0].wordCount > 0)
})

test('character sheet: defaults, saving, validation', async () => {
  const token = await register('sheet@example.com')
  const novel = (await call('POST', '/novels', { title: 'Sheet test' }, token)).body
  const c = (await call('POST', `/novels/${novel.id}/characters`, { name: 'Ann' }, token)).body

  // A new character starts with a filled-in sheet layout.
  assert.equal(c.sheet.age, '')
  assert.equal(c.sheet.keepsakes.length, 2)
  assert.equal(c.sheet.wheels.length, 2)
  assert.ok(c.sheet.wheels.every((w) => w.axes.length >= 3 && w.axes.every((a) => a.value === 0)))
  assert.ok(c.sheet.scales.some((s) => s.group === 'traits') && c.sheet.scales.some((s) => s.group === 'bonds'))

  const sheet = structuredClone(c.sheet)
  sheet.age = '46'
  sheet.wheels[0].axes[0].value = 3
  sheet.scales[0].value = 4
  const saved = await call('PATCH', `/characters/${c.id}`, { sheet }, token)
  assert.equal(saved.status, 200)
  const loaded = (await call('GET', `/characters/${c.id}`, null, token)).body
  assert.equal(loaded.sheet.age, '46')
  assert.equal(loaded.sheet.wheels[0].axes[0].value, 3)
  assert.equal(loaded.sheet.scales[0].value, 4)

  const tooFull = structuredClone(sheet)
  tooFull.wheels[0].axes[0].value = 9
  assert.equal((await call('PATCH', `/characters/${c.id}`, { sheet: tooFull }, token)).status, 400)
  const badGroup = structuredClone(sheet)
  badGroup.scales[0].group = 'nope'
  assert.equal((await call('PATCH', `/characters/${c.id}`, { sheet: badGroup }, token)).status, 400)
})

test('diary: one line per day, replacing, clearing, validation, private', async () => {
  const token = await register('diary@example.com')
  const other = await register('someone-else@example.com')
  assert.deepEqual((await call('GET', '/diary', null, token)).body, [])

  const saved = await call('PUT', '/diary/2026-12-11', { text: '  หมูกระทะ  ' }, token)
  assert.equal(saved.status, 200)
  assert.deepEqual(saved.body, { date: '2026-12-11', text: 'หมูกระทะ' })
  await call('PUT', '/diary/2026-12-03', { text: 'Movie, ramen' }, token)
  await call('PUT', '/diary/2026-12-11', { text: 'Hotpot' }, token) // replaces the day's line
  assert.deepEqual((await call('GET', '/diary', null, token)).body, [
    { date: '2026-12-03', text: 'Movie, ramen' },
    { date: '2026-12-11', text: 'Hotpot' },
  ])

  assert.equal((await call('PUT', '/diary/2026-12-11', { text: '   ' }, token)).status, 204, 'an empty line clears the day')
  assert.equal((await call('GET', '/diary', null, token)).body.length, 1)

  for (const [date, body] of [
    ['tomorrow', { text: 'x' }],
    ['2026-02-31', { text: 'x' }],
    ['2026-12-11', { text: 'x'.repeat(121) }],
    ['2026-12-11', {}],
    ['2026-12-11', undefined],
    ['2026-12-11', { text: 5 }],
  ]) {
    assert.equal((await call('PUT', `/diary/${date}`, body, token)).status, 400, JSON.stringify([date, body]))
  }

  assert.deepEqual((await call('GET', '/diary', null, other)).body, [], 'other users see nothing')
  assert.equal((await call('GET', '/diary')).status, 401)
})

test('money: empty at first, saved as a whole, validation, private', async () => {
  const token = await register('money@example.com')
  const other = await register('money-other@example.com')
  const empty = { budget: { title: '', total: null, additional: null, housing: null, debts: [], splits: [] }, assets: [], income: [] }
  assert.deepEqual((await call('GET', '/money', null, token)).body, empty)

  const money = {
    budget: {
      title: 'Test month',
      total: 1000,
      additional: null,
      housing: 250.5,
      debts: [{ name: 'Loan', amount: 100 }],
      splits: [{ name: 'Food', percent: 60 }],
    },
    assets: [{ name: 'Savings', group: 'cash', amount: 500, place: 'Bank' }],
    income: [{ name: 'Work', kind: 'Salary', amount: null, every: 'รายเดือน', note: '' }],
  }
  assert.equal((await call('PUT', '/money', money, token)).status, 200)
  assert.deepEqual((await call('GET', '/money', null, token)).body, money)

  await call('PUT', '/money', { ...money, assets: [] }, token)
  assert.deepEqual((await call('GET', '/money', null, token)).body, { ...money, assets: [] }, 'a second save replaces the first')

  for (const bad of [
    {},
    { ...money, budget: null },
    { ...money, assets: 'none' },
    { ...money, assets: [null] },
    { ...money, assets: [{ ...money.assets[0], group: 'gold' }] },
    { ...money, income: Array(51).fill(money.income[0]) },
    { ...money, budget: { ...money.budget, total: -1 } },
    { ...money, budget: { ...money.budget, total: '1000' } },
    { ...money, budget: { ...money.budget, splits: [{ name: 'Food', percent: 101 }] } },
  ]) {
    assert.equal((await call('PUT', '/money', bad, token)).status, 400, JSON.stringify(bad).slice(0, 120))
  }

  assert.deepEqual((await call('GET', '/money', null, other)).body, empty, 'other users see nothing')
  assert.equal((await call('GET', '/money')).status, 401)

  // Marked on the analysis panel: kept only when true, so older saves keep their shape.
  const marked = { ...money, budget: { ...money.budget, splits: [{ name: 'Food', percent: 60, saving: true }, { name: 'Fun', percent: 10, saving: false }] } }
  await call('PUT', '/money', marked, token)
  assert.deepEqual((await call('GET', '/money', null, token)).body.budget.splits, [{ name: 'Food', percent: 60, saving: true }, { name: 'Fun', percent: 10 }])

  assert.equal((await call('GET', '/analysis/status')).status, 401, 'the analysis routes need sign-in too')
  assert.equal((await call('POST', '/analysis/explain', { model: 'x', facts: {} })).status, 401)
  assert.equal((await call('GET', '/analysis/status', null, token)).body.privacy, 'server', 'with accounts on, "this computer" is not claimed')
})

test('characters, relations, notes', async () => {
  const token = await register('chars@example.com')
  const novel = (await call('POST', '/novels', { title: 'N' }, token)).body
  const a = (await call('POST', `/novels/${novel.id}/characters`, { name: 'Ann' }, token)).body
  const b = (await call('POST', `/novels/${novel.id}/characters`, { name: 'Bo', role: 'antagonist' }, token)).body
  assert.equal(a.fields.length, 5)

  const patched = await call('PATCH', `/characters/${a.id}`, { fields: [{ label: 'Age', value: '17' }], graph: { x: 10.4, y: 20 } }, token)
  assert.equal(patched.body.fields[0].value, '17')
  assert.deepEqual(patched.body.graph, { x: 10, y: 20 })

  assert.equal((await call('POST', `/novels/${novel.id}/relations`, { fromId: a.id, toId: a.id }, token)).status, 400)
  const rel = await call('POST', `/novels/${novel.id}/relations`, { fromId: a.id, toId: b.id, label: 'rivals' }, token)
  assert.equal(rel.status, 201)

  await call('DELETE', `/characters/${b.id}`, null, token)
  assert.equal((await call('GET', `/novels/${novel.id}/relations`, null, token)).body.length, 0, 'hidden while in Trash')

  const global = (await call('POST', '/notes', { title: 'Idea' }, token)).body
  const local = (await call('POST', '/notes', { title: 'Plot', novelId: novel.id }, token)).body
  assert.equal((await call('GET', '/notes', null, token)).body.length, 2)
  assert.deepEqual((await call('GET', `/notes?novelId=${novel.id}`, null, token)).body.map((n) => n.id), [local.id])
  await call('PATCH', `/notes/${global.id}`, { pinned: true }, token)
  assert.equal((await call('GET', '/notes', null, token)).body[0].id, global.id, 'pinned first')
})

test('trash: restore and permanent delete', async () => {
  const token = await register('trash@example.com')
  const novel = (await call('POST', '/novels', { title: 'Gone' }, token)).body
  const ch = (await call('POST', `/novels/${novel.id}/chapters`, {}, token)).body
  await call('PATCH', `/chapters/${ch.id}`, { content: '<p>words here</p>' }, token)

  await call('DELETE', `/novels/${novel.id}`, null, token)
  assert.equal((await call('GET', `/chapters/${ch.id}`, null, token)).status, 404, 'children hidden with the novel')
  let trash = (await call('GET', '/trash', null, token)).body
  assert.deepEqual(trash.items.map((i) => i.type), ['novel'], 'only the novel is listed')

  await call('POST', `/trash/novel/${novel.id}/restore`, null, token)
  assert.equal((await call('GET', `/chapters/${ch.id}`, null, token)).status, 200)

  await call('DELETE', `/novels/${novel.id}`, null, token)
  assert.equal((await call('DELETE', `/trash/novel/${novel.id}`, null, token)).status, 204)
  trash = (await call('GET', '/trash', null, token)).body
  assert.equal(trash.items.length, 0)
  assert.equal((await call('POST', `/trash/novel/${novel.id}/restore`, null, token)).status, 404)
})

test('users cannot see each other\'s data', async () => {
  const owner = await register('owner@example.com')
  const other = await register('other@example.com')
  const novel = (await call('POST', '/novels', { title: 'Private' }, owner)).body
  const ch = (await call('POST', `/novels/${novel.id}/chapters`, {}, owner)).body
  const note = (await call('POST', '/notes', { title: 'secret', novelId: novel.id }, owner)).body

  assert.equal((await call('GET', `/novels/${novel.id}`, null, other)).status, 404)
  assert.equal((await call('GET', `/chapters/${ch.id}`, null, other)).status, 404)
  assert.equal((await call('PATCH', `/chapters/${ch.id}`, { content: 'x' }, other)).status, 404)
  assert.equal((await call('GET', `/notes/${note.id}`, null, other)).status, 404)
  assert.equal((await call('POST', '/notes', { novelId: novel.id }, other)).status, 404)
  assert.equal((await call('DELETE', `/novels/${novel.id}`, null, other)).status, 404)
  assert.equal((await call('GET', '/novels', null, other)).body.length, 0)
})

test('board: round trip, revisions, validation, private per user', async () => {
  const token = await register('board@example.com')
  const other = await register('board-other@example.com')
  const put = (body, who = token) => call('PUT', '/board', body, who)
  const el = (id, more = {}) => ({ id, type: 'sticky', x: 0, y: 0, w: 160, h: 160, text: '', color: 'butter', size: 'm', ...more })
  const line = (more = {}) => ({ id: 'c1', from: 'a', to: 'b', fromSide: 'r', toSide: 'l', arrow: 'end', label: '', ...more })

  assert.deepEqual((await call('GET', '/board', null, token)).body, { rev: 0, elements: [], connectors: [] })
  assert.equal((await call('GET', '/board')).status, 401)

  const board = {
    elements: [
      el('a', { text: 'โน้ตแรก <b>not html</b>', junk: 'dropped' }),
      el('b', { type: 'shape', shape: 'diamond', x: 300.5, color: 'mint', size: 'l' }),
      el('f', { type: 'frame', w: 600, h: 400, text: 'Act one' }),
      el('p', { type: 'image', url: '/api/uploads/123e4567-e89b-12d3-a456-426614174000.png' }),
    ],
    connectors: [line({ label: 'then' })],
  }
  const first = await put({ rev: 0, ...board })
  assert.equal(first.status, 200)
  assert.deepEqual(first.body, { rev: 1 })
  const read = (await call('GET', '/board', null, token)).body
  assert.equal(read.rev, 1)
  assert.equal(read.elements[0].text, 'โน้ตแรก <b>not html</b>')
  assert.equal(read.elements[0].junk, undefined, 'unknown fields are not stored')
  assert.equal(read.elements[1].shape, 'diamond')
  assert.equal(read.elements[3].url, board.elements[3].url)
  assert.deepEqual(read.connectors, board.connectors)

  // A save based on an older copy is refused and changes nothing.
  const stale = await put({ rev: 0, elements: [], connectors: [] })
  assert.equal(stale.status, 409)
  assert.equal(stale.body.rev, 1)
  assert.equal((await call('GET', '/board', null, token)).body.elements.length, 4)
  assert.deepEqual((await put({ rev: 1, elements: [el('a')], connectors: [] })).body, { rev: 2 })

  // Another user has their own board and cannot see or replace this one.
  assert.deepEqual((await call('GET', '/board', null, other)).body, { rev: 0, elements: [], connectors: [] })
  assert.equal((await put({ rev: 2, elements: [], connectors: [] }, other)).status, 409)
  assert.deepEqual((await put({ rev: 0, elements: [el('x')], connectors: [] }, other)).body, { rev: 1 })
  assert.equal((await call('GET', '/board', null, token)).body.elements[0].id, 'a')

  const bad = async (elements, connectors = []) => (await put({ rev: 2, elements, connectors })).status
  assert.equal(await bad([el('a', { type: 'script' })]), 400, 'unknown type')
  assert.equal(await bad([el('a', { x: 1e9 })]), 400, 'position out of bounds')
  assert.equal(await bad([el('a', { y: null })]), 400, 'position must be a number')
  assert.equal(await bad([el('a', { w: 0 })]), 400, 'size out of bounds')
  assert.equal(await bad([el('a', { h: 99999 })]), 400, 'size out of bounds')
  assert.equal(await bad([el('a', { color: '#ff0000' })]), 400, 'colour is a name from the list')
  assert.equal(await bad([el('a', { color: 'url(javascript:alert(1))' })]), 400)
  assert.equal(await bad([el('a', { size: 'xl' })]), 400)
  assert.equal(await bad([el('a', { text: 'x'.repeat(2001) })]), 400, 'text too long')
  assert.equal(await bad([el('a', { text: 5 })]), 400)
  assert.equal(await bad([el('a'), el('a')]), 400, 'ids are unique')
  assert.equal(await bad([el('a', { id: '<img>' })]), 400)
  assert.equal(await bad([el('a', { type: 'shape' })]), 400, 'a shape needs its kind')
  assert.equal(await bad([el('a'), el('b')], [line({ to: 'gone' })]), 400, 'connector to nothing')
  assert.equal(await bad([el('a'), el('b')], [line({ to: 'a' })]), 400, 'connector to itself')
  assert.equal(await bad([el('a'), el('b')], [line({ id: 'a' })]), 400, 'connector id clashes')
  assert.equal(await bad([el('a'), el('b')], [line({ arrow: 'fancy' })]), 400)
  assert.equal(await bad([el('a'), el('b')], [line({ label: 'x'.repeat(121) })]), 400)
  for (const url of ['javascript:alert(1)', 'data:image/png;base64,AAAA', 'https://example.com/a.png', '/api/uploads/../db.json', '//evil.example/a.png', undefined]) {
    assert.equal(await bad([el('a', { type: 'image', url })]), 400, `picture url ${url}`)
  }
  assert.equal(await bad(Array.from({ length: 501 }, (_, i) => el('e' + i))), 400, 'too many elements')
  assert.equal(await bad(Array.from({ length: 101 }, (_, i) => el('e' + i, { text: 'x'.repeat(2000) }))), 400, 'too much text in all')
  assert.equal(await bad('nope'), 400)
  assert.equal((await put({ rev: 2 })).status, 400)
  // Lock, link, comment and alternative text.
  for (const address of ['javascript:alert(1)', 'JaVaScRiPt:alert(1)', ' https://example.com', 'data:text/html,<script>1</script>', 'vbscript:x', 'file:///c:/x', 'example.com', '//example.com', 'https://', 'https://user:pw@example.com/', 'https://example.com/' + 'a'.repeat(500), 5, {}]) {
    assert.equal(await bad([el('a', { link: address })]), 400, `link ${JSON.stringify(address)}`)
  }
  assert.equal(await bad([el('a', { locked: 'yes' })]), 400)
  assert.equal(await bad([el('a', { locked: 1 })]), 400)
  assert.equal(await bad([el('a', { comment: 'x'.repeat(1001) })]), 400)
  assert.equal(await bad([el('a', { comment: 7 })]), 400)
  assert.equal(await bad([el('a', { type: 'image', url: board.elements[3].url, alt: 'x'.repeat(301) })]), 400)
  assert.equal(await bad(Array.from({ length: 201 }, (_, i) => el('e' + i, { comment: 'x'.repeat(1000) }))), 400, 'comments count towards the text in all')
  assert.equal((await call('GET', '/board', null, token)).body.rev, 2, 'refused saves change nothing')

  const extras = [
    el('a', { locked: true, link: 'https://example.com/a?b=1#c', comment: 'ดูอีกที <b>not html</b>', alt: 'ignored: not a picture' }),
    el('b', { locked: false, link: '', comment: '', alt: '' }),
    el('p', { type: 'image', url: board.elements[3].url, alt: 'แมวบนโต๊ะ', link: 'HTTP://example.com' }),
  ]
  assert.deepEqual((await put({ rev: 2, elements: extras, connectors: [] })).body, { rev: 3 })
  const kept = (await call('GET', '/board', null, token)).body.elements
  assert.deepEqual([kept[0].locked, kept[0].link, kept[0].comment, kept[0].alt], [true, 'https://example.com/a?b=1#c', 'ดูอีกที <b>not html</b>', undefined])
  assert.deepEqual(Object.keys(kept[1]), ['id', 'type', 'x', 'y', 'w', 'h', 'text', 'color', 'size'], 'empty extras are not stored')
  assert.deepEqual([kept[2].alt, kept[2].link], ['แมวบนโต๊ะ', 'HTTP://example.com'])

  // The largest board allowed still fits the JSON body limit (Thai is three bytes a character).
  const address = 'https://example.com/' + 'ก'.repeat(480)
  const full = Array.from({ length: 500 }, (_, i) => el('e' + i, { text: i < 50 ? 'ก'.repeat(2000) : '', comment: i < 100 ? 'ก'.repeat(1000) : '', link: address, locked: true }))
  const lines = Array.from({ length: 500 }, (_, i) => line({ id: 'c' + i, from: 'e' + i, to: 'e' + ((i + 1) % 500), label: 'ก'.repeat(120) }))
  const largest = { rev: 3, elements: full, connectors: lines }
  assert.ok(Buffer.byteLength(JSON.stringify(largest)) < 5 * 1024 * 1024 / 2, 'well under the 5 MB body limit')
  assert.equal((await put(largest)).status, 200)
})

test('data survives a restart (written to db.json)', async () => {
  await new Promise((r) => setTimeout(r, 400)) // let the debounced write happen
  const file = JSON.parse(fs.readFileSync(path.join(dataDir, 'db.json'), 'utf8'))
  assert.ok(file.users.length >= 5)
  assert.ok(file.chapters.length >= 3)
})
