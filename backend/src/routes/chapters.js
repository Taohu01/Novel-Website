import { Router } from 'express'
import { ownChapter, ownNovel } from '../lib/access.js'
import { db } from '../lib/db.js'
import { defined, HttpError, idList, oneOf, text } from '../lib/validate.js'
import { countHtmlWords, excerpt } from '../lib/words.js'
import { logWords } from '../lib/writing.js'

const router = Router()

export const STATUSES = ['planned', 'drafting', 'revising', 'done']
const MAX_CONTENT = 3_000_000
const MAX_VERSIONS = 50
const AUTO_VERSION_MINUTES = 10

const summary = ({ content: _content, ...chapter }) => chapter

function snapshot(chapter, label = '') {
  const version = db.insert('chapterVersions', {
    chapterId: chapter.id,
    userId: chapter.userId,
    title: chapter.title,
    content: chapter.content,
    wordCount: chapter.wordCount,
    label,
  })
  const versions = db
    .list('chapterVersions', (v) => v.chapterId === chapter.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const keep = new Set(versions.slice(0, MAX_VERSIONS).map((v) => v.id))
  db.removeWhere('chapterVersions', (v) => v.chapterId === chapter.id && !keep.has(v.id))
  return version
}

function latestVersion(chapterId) {
  return db
    .list('chapterVersions', (v) => v.chapterId === chapterId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]
}

const touchNovel = (novelId) => db.update('novels', novelId, { lastActivityAt: new Date().toISOString() })

router.get('/novels/:novelId/chapters', (req, res) => {
  ownNovel(req.user.id, req.params.novelId)
  const chapters = db
    .list('chapters', (c) => c.novelId === req.params.novelId && !c.deletedAt)
    .sort((a, b) => a.order - b.order)
  res.json(chapters.map(summary))
})

router.post('/novels/:novelId/chapters', (req, res) => {
  const novel = ownNovel(req.user.id, req.params.novelId)
  const siblings = db.list('chapters', (c) => c.novelId === novel.id && !c.deletedAt)
  const order = siblings.reduce((max, c) => Math.max(max, c.order), 0) + 1
  const chapter = db.insert('chapters', {
    novelId: novel.id,
    userId: req.user.id,
    title: text(req.body.title, { field: 'Title', max: 200 }) || `Chapter ${siblings.length + 1}`,
    content: '',
    excerpt: '',
    wordCount: 0,
    status: oneOf(req.body.status, STATUSES, 'status') || 'planned',
    order,
    deletedAt: null,
  })
  touchNovel(novel.id)
  res.status(201).json(chapter)
})

router.post('/novels/:novelId/chapters/reorder', (req, res) => {
  const novel = ownNovel(req.user.id, req.params.novelId)
  idList(req.body.ids).forEach((id, index) => {
    const chapter = db.get('chapters', id)
    if (chapter?.novelId === novel.id && chapter.userId === req.user.id) chapter.order = index + 1
  })
  db.touch()
  res.status(204).end()
})

router.get('/chapters/:id', (req, res) => {
  res.json(ownChapter(req.user.id, req.params.id))
})

router.patch('/chapters/:id', (req, res) => {
  const chapter = ownChapter(req.user.id, req.params.id)
  const patch = defined({
    title: text(req.body.title, { field: 'Title', max: 200, required: req.body.title !== undefined }),
    status: oneOf(req.body.status, STATUSES, 'status'),
  })

  const content = text(req.body.content, { field: 'Content', max: MAX_CONTENT, trim: false })
  if (content !== undefined && content !== chapter.content) {
    const wordCount = countHtmlWords(content)
    logWords(req.user.id, wordCount - (chapter.wordCount || 0))
    Object.assign(patch, { content, wordCount, excerpt: excerpt(content) })
  }

  const updated = db.update('chapters', chapter.id, patch)
  if (patch.content !== undefined) {
    touchNovel(chapter.novelId)
    const last = latestVersion(chapter.id)
    const due = !last || Date.now() - Date.parse(last.createdAt) > AUTO_VERSION_MINUTES * 60 * 1000
    if (due) snapshot(updated, 'Autosave')
  }
  res.json(summary(updated))
})

router.delete('/chapters/:id', (req, res) => {
  const chapter = ownChapter(req.user.id, req.params.id)
  db.update('chapters', chapter.id, { deletedAt: new Date().toISOString() })
  res.status(204).end()
})

router.get('/chapters/:id/versions', (req, res) => {
  const chapter = ownChapter(req.user.id, req.params.id)
  const versions = db
    .list('chapterVersions', (v) => v.chapterId === chapter.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  res.json(versions.map(summary))
})

router.post('/chapters/:id/versions', (req, res) => {
  const chapter = ownChapter(req.user.id, req.params.id)
  const label = text(req.body.label, { field: 'Label', max: 100 }) || 'Saved by you'
  res.status(201).json(summary(snapshot(chapter, label)))
})

router.get('/chapters/:id/versions/:versionId', (req, res) => {
  const chapter = ownChapter(req.user.id, req.params.id)
  const version = db.get('chapterVersions', req.params.versionId)
  if (!version || version.chapterId !== chapter.id) throw new HttpError(404, 'Version not found.')
  res.json(version)
})

router.post('/chapters/:id/versions/:versionId/restore', (req, res) => {
  const chapter = ownChapter(req.user.id, req.params.id)
  const version = db.get('chapterVersions', req.params.versionId)
  if (!version || version.chapterId !== chapter.id) throw new HttpError(404, 'Version not found.')

  snapshot(chapter, 'Before restore') // so restoring is itself undoable
  const restored = db.update('chapters', chapter.id, {
    content: version.content,
    wordCount: version.wordCount,
    excerpt: excerpt(version.content),
  })
  res.json(restored)
})

export default router
