import { Router } from 'express'
import { isActiveNovel } from '../lib/access.js'
import { db } from '../lib/db.js'
import { purgeExpired, purgers, TRASH_DAYS } from '../lib/purge.js'
import { HttpError } from '../lib/validate.js'

const router = Router()

const COLLECTION = { novel: 'novels', chapter: 'chapters', character: 'characters', note: 'notes' }

function trashedItems(userId) {
  const novelTitle = (id) => db.get('novels', id)?.title ?? ''
  const mine = (doc) => doc.userId === userId && doc.deletedAt
  // Children of a novel that is itself in the Trash come back with the novel,
  // so only items whose novel is still active are listed separately.
  const insideActive = (doc) => !doc.novelId || isActiveNovel(userId, doc.novelId)

  const items = [
    ...db.list('novels', mine).map((n) => ({ type: 'novel', id: n.id, title: n.title, novelTitle: '', deletedAt: n.deletedAt })),
    ...db
      .list('chapters', (c) => mine(c) && insideActive(c))
      .map((c) => ({ type: 'chapter', id: c.id, title: c.title, novelTitle: novelTitle(c.novelId), deletedAt: c.deletedAt })),
    ...db
      .list('characters', (c) => mine(c) && insideActive(c))
      .map((c) => ({ type: 'character', id: c.id, title: c.name, novelTitle: novelTitle(c.novelId), deletedAt: c.deletedAt })),
    ...db
      .list('notes', (n) => mine(n) && insideActive(n))
      .map((n) => ({ type: 'note', id: n.id, title: n.title || 'Untitled note', novelTitle: n.novelId ? novelTitle(n.novelId) : '', deletedAt: n.deletedAt })),
  ]
  return items.sort((a, b) => b.deletedAt.localeCompare(a.deletedAt))
}

function trashed(userId, type, id) {
  const collection = COLLECTION[type]
  if (!collection) throw new HttpError(400, 'Unknown item type.')
  const doc = db.get(collection, id)
  if (!doc || doc.userId !== userId || !doc.deletedAt) throw new HttpError(404, 'Item not found in the Trash.')
  return { collection, doc }
}

router.get('/trash', (req, res) => {
  purgeExpired()
  res.json({ retentionDays: TRASH_DAYS, items: trashedItems(req.user.id) })
})

router.post('/trash/:type/:id/restore', (req, res) => {
  const { collection, doc } = trashed(req.user.id, req.params.type, req.params.id)
  if (doc.novelId && !isActiveNovel(req.user.id, doc.novelId)) throw new HttpError(409, 'Restore its novel first.')
  db.update(collection, doc.id, { deletedAt: null })
  res.status(204).end()
})

router.delete('/trash/:type/:id', (req, res) => {
  const { doc } = trashed(req.user.id, req.params.type, req.params.id)
  purgers[req.params.type](doc.id)
  res.status(204).end()
})

router.delete('/trash', (req, res) => {
  for (const item of trashedItems(req.user.id)) purgers[item.type](item.id)
  res.status(204).end()
})

export default router
