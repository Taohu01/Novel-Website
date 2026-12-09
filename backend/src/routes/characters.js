import { randomUUID } from 'node:crypto'
import { Router } from 'express'
import { ownCharacter, ownNovel } from '../lib/access.js'
import { db } from '../lib/db.js'
import { defaultSheet, parseSheet, withSheet } from '../lib/sheet.js'
import { defined, HttpError, oneOf, text } from '../lib/validate.js'

const router = Router()

export const ROLES = ['protagonist', 'antagonist', 'supporting', 'minor']
// Age lives on the sheet, so it is not a default note.
const DEFAULT_FIELDS = ['Appearance', 'Personality', 'What they want', 'What they fear', 'Backstory']

function parseFields(value) {
  if (value === undefined) return undefined
  if (!Array.isArray(value) || value.length > 60) throw new HttpError(400, 'fields must be a list (max 60).')
  return value.map((field) => ({
    id: typeof field?.id === 'string' && field.id ? field.id.slice(0, 64) : randomUUID(),
    label: text(field?.label ?? '', { field: 'Field name', max: 100 }) ?? '',
    value: text(field?.value ?? '', { field: 'Field value', max: 20000, trim: false }) ?? '',
  }))
}

function parseGraph(value) {
  if (value === undefined) return undefined
  const { x, y } = value ?? {}
  if (!Number.isFinite(x) || !Number.isFinite(y)) throw new HttpError(400, 'graph needs numeric x and y.')
  return { x: Math.round(x), y: Math.round(y) }
}

function fields(body, required) {
  return defined({
    name: text(body.name, { field: 'Name', max: 120, required }),
    role: oneOf(body.role, ROLES, 'role'),
    summary: text(body.summary, { field: 'Summary', max: 2000 }),
    imageUrl: text(body.imageUrl, { field: 'Image', max: 2000 }),
    fields: parseFields(body.fields),
    graph: parseGraph(body.graph),
    sheet: parseSheet(body.sheet),
  })
}

router.get('/novels/:novelId/characters', (req, res) => {
  ownNovel(req.user.id, req.params.novelId)
  const characters = db
    .list('characters', (c) => c.novelId === req.params.novelId && !c.deletedAt)
    .sort((a, b) => a.name.localeCompare(b.name))
  res.json(characters.map(withSheet))
})

router.post('/novels/:novelId/characters', (req, res) => {
  const novel = ownNovel(req.user.id, req.params.novelId)
  const character = db.insert('characters', {
    role: 'supporting',
    summary: '',
    imageUrl: '',
    fields: DEFAULT_FIELDS.map((label) => ({ id: randomUUID(), label, value: '' })),
    graph: null,
    sheet: defaultSheet(),
    ...fields(req.body, true),
    novelId: novel.id,
    userId: req.user.id,
    deletedAt: null,
  })
  res.status(201).json(character)
})

router.get('/characters/:id', (req, res) => {
  res.json(withSheet(ownCharacter(req.user.id, req.params.id)))
})

router.patch('/characters/:id', (req, res) => {
  const character = ownCharacter(req.user.id, req.params.id)
  res.json(withSheet(db.update('characters', character.id, fields(req.body, false))))
})

router.delete('/characters/:id', (req, res) => {
  const character = ownCharacter(req.user.id, req.params.id)
  db.update('characters', character.id, { deletedAt: new Date().toISOString() })
  res.status(204).end()
})

export default router
