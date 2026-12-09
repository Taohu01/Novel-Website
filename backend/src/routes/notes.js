import { Router } from 'express'
import { isActiveNovel, ownNote, ownNovel } from '../lib/access.js'
import { db } from '../lib/db.js'
import { defined, HttpError, text } from '../lib/validate.js'

const router = Router()

// novelId: a novel id, or null for a note that belongs to no novel.
function parseNovelId(userId, value) {
  if (value === undefined) return undefined
  if (value === null || value === '') return null
  if (typeof value !== 'string') throw new HttpError(400, 'novelId must be an id.')
  return ownNovel(userId, value).id
}

function fields(userId, body) {
  if (body.pinned !== undefined && typeof body.pinned !== 'boolean') throw new HttpError(400, 'pinned must be true or false.')
  return defined({
    title: text(body.title, { field: 'Title', max: 200 }),
    content: text(body.content, { field: 'Content', max: 1_000_000, trim: false }),
    novelId: parseNovelId(userId, body.novelId),
    pinned: body.pinned,
  })
}

// ?novelId=<id> lists one novel's notes; without it, every note the user can see.
router.get('/notes', (req, res) => {
  const { novelId } = req.query
  if (novelId) ownNovel(req.user.id, novelId)
  const notes = db
    .list(
      'notes',
      (n) =>
        n.userId === req.user.id &&
        !n.deletedAt &&
        (novelId ? n.novelId === novelId : !n.novelId || isActiveNovel(req.user.id, n.novelId)),
    )
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt.localeCompare(a.updatedAt))
  res.json(notes)
})

router.post('/notes', (req, res) => {
  const note = db.insert('notes', {
    title: '',
    content: '',
    novelId: null,
    pinned: false,
    ...fields(req.user.id, req.body),
    userId: req.user.id,
    deletedAt: null,
  })
  res.status(201).json(note)
})

router.get('/notes/:id', (req, res) => {
  res.json(ownNote(req.user.id, req.params.id))
})

router.patch('/notes/:id', (req, res) => {
  const note = ownNote(req.user.id, req.params.id)
  res.json(db.update('notes', note.id, fields(req.user.id, req.body)))
})

router.delete('/notes/:id', (req, res) => {
  const note = ownNote(req.user.id, req.params.id)
  db.update('notes', note.id, { deletedAt: new Date().toISOString() })
  res.status(204).end()
})

export default router
