// Default mode: no sign-in, one owner account, reachable only from this computer.
import assert from 'node:assert/strict'
import os from 'node:os'
import http from 'node:http'
import { after, before, test } from 'node:test'
import { startServer } from './server.js'

let BASE
let stopServer

before(async () => {
  ;({ base: BASE, stop: stopServer } = await startServer(4198))
})

after(() => stopServer())

async function call(method, url, body) {
  const res = await fetch(BASE + url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  })
  return { status: res.status, body: res.status === 204 ? null : await res.json() }
}

test('works without signing in', async () => {
  assert.equal((await call('GET', '/health')).body.auth, 'none')

  const me = await call('GET', '/auth/me')
  assert.equal(me.status, 200)
  assert.equal(me.body.openAccess, true)

  const novel = await call('POST', '/novels', { title: 'No login needed' })
  assert.equal(novel.status, 201)
  const list = await call('GET', '/novels')
  assert.deepEqual(
    list.body.map((n) => n.title),
    ['No login needed'],
  )

  const renamed = await call('PATCH', '/auth/me', { name: 'Ploy' })
  assert.equal(renamed.body.name, 'Ploy')
  assert.equal(renamed.body.openAccess, true)
})

test('sign-up and sign-in are turned off', async () => {
  const res = await call('POST', '/auth/register', { email: 'x@example.com', password: 'password123' })
  assert.equal(res.status, 400)
})

test('only reachable from this computer', async () => {
  const lan = Object.values(os.networkInterfaces())
    .flat()
    .find((a) => a && a.family === 'IPv4' && !a.internal)
  if (!lan) return // no network card to try from
  const port = new URL(BASE).port
  await assert.rejects(fetch(`http://${lan.address}:${port}/api/health`, { signal: AbortSignal.timeout(3000) }))
})

test('refuses requests made under another host name (DNS rebinding)', async () => {
  const status = (host) =>
    new Promise((resolve, reject) => {
      http.get(BASE + '/money', { headers: { host } }, (res) => resolve(res.resume().statusCode)).on('error', reject)
    })
  assert.equal(await status('localhost:5173'), 200)
  assert.equal(await status('127.0.0.1:4000'), 200)
  assert.equal(await status('evil.example:4000'), 403)
  assert.equal(await status('192.168.1.20:5173'), 403)
})
