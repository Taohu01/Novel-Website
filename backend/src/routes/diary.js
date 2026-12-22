import { Router } from 'express'
import { db } from '../lib/db.js'
import { HttpError, text } from '../lib/validate.js'

const router = Router()

const MAX_LENGTH = 120

// A real calendar day written YYYY-MM-DD (so not 2026-02-31).
function parseDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new HttpError(400, 'Date must look like 2026-12-11.')
  const day = new Date(`${value}T00:00:00Z`)
  if (Number.isNaN(day.getTime()) || day.toISOString().slice(0, 10) !== value) throw new HttpError(400, 'That is not a real date.')
  return value
}

// Every day the user has written a line for, oldest first.
router.get('/diary', (req, res) => {
  const entries = db
    .list('diary', (e) => e.userId === req.user.id)
    .map(({ date, text }) => ({ date, text }))
    .sort((a, b) => a.date.localeCompare(b.date))
  res.json(entries)
})

// One short line about what the user did that day. An empty line removes the day's entry.
router.put('/diary/:date', (req, res) => {
  const date = parseDate(req.params.date)
  const line = text(req.body?.text, { field: 'Note', max: MAX_LENGTH })
  if (line === undefined) throw new HttpError(400, 'Note is required.')

  const existing = db.find('diary', (e) => e.userId === req.user.id && e.date === date)
  if (!line) {
    if (existing) db.removeWhere('diary', (e) => e.id === existing.id)
    return res.status(204).end()
  }
  const entry = existing ? db.update('diary', existing.id, { text: line }) : db.insert('diary', { userId: req.user.id, date, text: line })
  res.json({ date, text: entry.text })
})

export default router
