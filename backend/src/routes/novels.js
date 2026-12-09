import { Router } from 'express'
import { ownNovel } from '../lib/access.js'
import { db } from '../lib/db.js'
import { defined, HttpError, text } from '../lib/validate.js'

const router = Router()

// Keep in step with GENRES in frontend/src/config.js.
export const GENRES = [
  'Fantasy',
  'Romance',
  'Science fiction',
  'Mystery',
  'Thriller',
  'Horror',
  'Drama',
  'Adventure',
  'Action',
  'Historical',
  'Comedy',
  'Slice of life',
  'Young adult',
  "Boys' love",
  "Girls' love",
  'Fan fiction',
  'Poetry',
  'Other',
]

// Empty means "no genre". Matching ignores case, so older free-text values like "fantasy" still fit.
function genre(value) {
  const name = text(value, { field: 'Genre', max: 80 })
  if (!name) return name
  const match = GENRES.find((g) => g.toLowerCase() === name.toLowerCase())
  if (!match) throw new HttpError(400, `Genre must be one of: ${GENRES.join(', ')}.`)
  return match
}

function withCounts(novel) {
  const chapters = db.list('chapters', (c) => c.novelId === novel.id && !c.deletedAt)
  return {
    ...novel,
    chapterCount: chapters.length,
    wordCount: chapters.reduce((sum, c) => sum + (c.wordCount || 0), 0),
    characterCount: db.list('characters', (c) => c.novelId === novel.id && !c.deletedAt).length,
  }
}

function fields(body, required) {
  return defined({
    title: text(body.title, { field: 'Title', max: 200, required }),
    description: text(body.description, { field: 'Description', max: 5000 }),
    genre: genre(body.genre),
    coverUrl: text(body.coverUrl, { field: 'Cover', max: 2000 }),
  })
}

router.get('/novels', (req, res) => {
  const novels = db
    .list('novels', (n) => n.userId === req.user.id && !n.deletedAt)
    .sort((a, b) => (b.lastActivityAt || b.updatedAt).localeCompare(a.lastActivityAt || a.updatedAt))
  res.json(novels.map(withCounts))
})

router.post('/novels', (req, res) => {
  const novel = db.insert('novels', {
    description: '',
    genre: '',
    coverUrl: '',
    ...fields(req.body, true),
    userId: req.user.id,
    lastActivityAt: new Date().toISOString(),
    deletedAt: null,
  })
  res.status(201).json(withCounts(novel))
})

router.get('/novels/:id', (req, res) => {
  res.json(withCounts(ownNovel(req.user.id, req.params.id)))
})

router.patch('/novels/:id', (req, res) => {
  const novel = ownNovel(req.user.id, req.params.id)
  res.json(withCounts(db.update('novels', novel.id, fields(req.body, false))))
})

router.delete('/novels/:id', (req, res) => {
  const novel = ownNovel(req.user.id, req.params.id)
  db.update('novels', novel.id, { deletedAt: new Date().toISOString() })
  res.status(204).end()
})

export default router
