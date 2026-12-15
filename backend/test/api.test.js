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
    ['2026-12-11', { text: 5 }],
  ]) {
    assert.equal((await call('PUT', `/diary/${date}`, body, token)).status, 400, JSON.stringify([date, body]))
  }

  assert.deepEqual((await call('GET', '/diary', null, other)).body, [], 'other users see nothing')
  assert.equal((await call('GET', '/diary')).status, 401)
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

test('data survives a restart (written to db.json)', async () => {
  await new Promise((r) => setTimeout(r, 400)) // let the debounced write happen
  const file = JSON.parse(fs.readFileSync(path.join(dataDir, 'db.json'), 'utf8'))
  assert.ok(file.users.length >= 5)
  assert.ok(file.chapters.length >= 3)
})
