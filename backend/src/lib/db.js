import { randomUUID } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'

// Local JSON database. The whole dataset lives in memory and is written to
// <DATA_DIR>/db.json shortly after every change (temp file + rename, so a crash
// mid-write never leaves a half-written file). Routes only use `db` below, so
// this module can later be swapped for Supabase/Postgres without touching them.

export const DATA_DIR = path.resolve(process.env.DATA_DIR || '.data')
const DB_FILE = path.join(DATA_DIR, 'db.json')
const BACKUP_FILE = path.join(DATA_DIR, 'db.backup.json')

const COLLECTIONS = [
  'users',
  'sessions',
  'novels',
  'chapters',
  'chapterVersions',
  'characters',
  'relations',
  'notes',
  'writingLog',
  'diary',
  'money',
  'boards',
]

fs.mkdirSync(DATA_DIR, { recursive: true })

function load() {
  if (!fs.existsSync(DB_FILE)) return {}
  const raw = fs.readFileSync(DB_FILE, 'utf8')
  let parsed
  try {
    parsed = JSON.parse(raw)
  } catch {
    // Never overwrite a file we could not read: stop and let a human look.
    throw new Error(`${DB_FILE} is not valid JSON. Restore it from ${BACKUP_FILE} and restart.`)
  }
  // One known-good copy per start, in case something goes wrong later.
  fs.copyFileSync(DB_FILE, BACKUP_FILE)
  return parsed
}

const data = load()
for (const name of COLLECTIONS) data[name] ||= []

let timer = null

export function flush() {
  clearTimeout(timer)
  timer = null
  const tmp = `${DB_FILE}.tmp`
  fs.writeFileSync(tmp, JSON.stringify(data))
  fs.renameSync(tmp, DB_FILE)
}

function changed() {
  if (!timer) timer = setTimeout(flush, 250)
}

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    flush()
    process.exit(0)
  })
}
process.on('exit', () => {
  if (timer) flush()
})

const now = () => new Date().toISOString()

export const db = {
  list(collection, predicate = () => true) {
    return data[collection].filter(predicate)
  },
  find(collection, predicate) {
    return data[collection].find(predicate) ?? null
  },
  get(collection, id) {
    return data[collection].find((doc) => doc.id === id) ?? null
  },
  insert(collection, fields) {
    const doc = { id: randomUUID(), ...fields, createdAt: now(), updatedAt: now() }
    data[collection].push(doc)
    changed()
    return doc
  },
  update(collection, id, patch) {
    const doc = db.get(collection, id)
    if (!doc) return null
    Object.assign(doc, patch, { updatedAt: now() })
    changed()
    return doc
  },
  removeWhere(collection, predicate) {
    const before = data[collection].length
    data[collection] = data[collection].filter((doc) => !predicate(doc))
    const removed = before - data[collection].length
    if (removed) changed()
    return removed
  },
  // Call after mutating a document in place without update().
  touch: changed,
}
