import { Router } from 'express'
import { isActiveNovel } from '../lib/access.js'
import { db } from '../lib/db.js'
import { writingStats } from '../lib/writing.js'

const router = Router()

router.get('/stats', (req, res) => {
  const userId = req.user.id
  const novels = db.list('novels', (n) => n.userId === userId && !n.deletedAt)
  const chapters = db.list('chapters', (c) => c.userId === userId && !c.deletedAt && isActiveNovel(userId, c.novelId))
  const titles = new Map(novels.map((n) => [n.id, n.title]))

  const recentChapters = [...chapters]
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, 5)
    .map((c) => ({
      id: c.id,
      novelId: c.novelId,
      novelTitle: titles.get(c.novelId),
      title: c.title,
      excerpt: c.excerpt,
      wordCount: c.wordCount,
      updatedAt: c.updatedAt,
    }))

  // Novels for the bookshelf, oldest first (the order they were started).
  const wordsByNovel = new Map()
  for (const c of chapters) wordsByNovel.set(c.novelId, (wordsByNovel.get(c.novelId) || 0) + (c.wordCount || 0))
  const chaptersByNovel = new Map()
  for (const c of chapters) chaptersByNovel.set(c.novelId, (chaptersByNovel.get(c.novelId) || 0) + 1)
  const shelf = [...novels]
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .map((n) => ({
      id: n.id,
      title: n.title,
      genre: n.genre,
      wordCount: wordsByNovel.get(n.id) || 0,
      chapterCount: chaptersByNovel.get(n.id) || 0,
      lastActivityAt: n.lastActivityAt || n.updatedAt,
    }))

  res.json({
    ...writingStats(userId),
    novels: shelf,
    novelCount: novels.length,
    chapterCount: chapters.length,
    totalWords: chapters.reduce((sum, c) => sum + (c.wordCount || 0), 0),
    recentChapters,
  })
})

export default router
