import { Router } from 'express'
import { ownNovel, ownRelation } from '../lib/access.js'
import { db } from '../lib/db.js'
import { HttpError, text } from '../lib/validate.js'

const router = Router()

const activeCharacterIds = (novelId) =>
  new Set(db.list('characters', (c) => c.novelId === novelId && !c.deletedAt).map((c) => c.id))

router.get('/novels/:novelId/relations', (req, res) => {
  ownNovel(req.user.id, req.params.novelId)
  const active = activeCharacterIds(req.params.novelId)
  // Relations to a character in the Trash stay stored but are hidden until it is restored.
  res.json(db.list('relations', (r) => r.novelId === req.params.novelId && active.has(r.fromId) && active.has(r.toId)))
})

router.post('/novels/:novelId/relations', (req, res) => {
  const novel = ownNovel(req.user.id, req.params.novelId)
  const { fromId, toId } = req.body
  const active = activeCharacterIds(novel.id)
  if (!active.has(fromId) || !active.has(toId)) throw new HttpError(400, 'Pick two characters from this novel.')
  if (fromId === toId) throw new HttpError(400, 'A relation needs two different characters.')

  const relation = db.insert('relations', {
    novelId: novel.id,
    userId: req.user.id,
    fromId,
    toId,
    label: text(req.body.label, { field: 'Label', max: 120 }) ?? '',
  })
  res.status(201).json(relation)
})

router.patch('/relations/:id', (req, res) => {
  const relation = ownRelation(req.user.id, req.params.id)
  const label = text(req.body.label, { field: 'Label', max: 120 }) ?? relation.label
  res.json(db.update('relations', relation.id, { label }))
})

router.delete('/relations/:id', (req, res) => {
  const relation = ownRelation(req.user.id, req.params.id)
  db.removeWhere('relations', (r) => r.id === relation.id)
  res.status(204).end()
})

export default router
