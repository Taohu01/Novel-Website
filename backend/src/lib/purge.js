import { db } from './db.js'

// Permanent deletes, used by the Trash. Each removes everything that hangs off the item.

export function purgeChapter(id) {
  db.removeWhere('chapterVersions', (v) => v.chapterId === id)
  db.removeWhere('chapters', (c) => c.id === id)
}

export function purgeCharacter(id) {
  db.removeWhere('relations', (r) => r.fromId === id || r.toId === id)
  db.removeWhere('characters', (c) => c.id === id)
}

export function purgeNote(id) {
  db.removeWhere('notes', (n) => n.id === id)
}

export function purgeNovel(id) {
  const chapterIds = new Set(db.list('chapters', (c) => c.novelId === id).map((c) => c.id))
  db.removeWhere('chapterVersions', (v) => chapterIds.has(v.chapterId))
  db.removeWhere('chapters', (c) => c.novelId === id)
  db.removeWhere('relations', (r) => r.novelId === id)
  db.removeWhere('characters', (c) => c.novelId === id)
  db.removeWhere('notes', (n) => n.novelId === id)
  db.removeWhere('novels', (n) => n.id === id)
}

export const purgers = { novel: purgeNovel, chapter: purgeChapter, character: purgeCharacter, note: purgeNote }

export const TRASH_DAYS = 30

// Empties anything that has been in the Trash longer than TRASH_DAYS.
export function purgeExpired() {
  const cutoff = Date.now() - TRASH_DAYS * 24 * 60 * 60 * 1000
  const expired = (doc) => doc.deletedAt && Date.parse(doc.deletedAt) < cutoff
  for (const novel of db.list('novels', expired)) purgeNovel(novel.id)
  for (const chapter of db.list('chapters', expired)) purgeChapter(chapter.id)
  for (const character of db.list('characters', expired)) purgeCharacter(character.id)
  for (const note of db.list('notes', expired)) purgeNote(note.id)
}
