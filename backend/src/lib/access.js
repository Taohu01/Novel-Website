import { db } from './db.js'
import { HttpError } from './validate.js'

// Ownership checks. Anything deleted (in the Trash) or belonging to someone else
// is reported as "not found", so ids of other users' data are never confirmed.

const notFound = (what) => new HttpError(404, `${what} not found.`)

export function ownNovel(userId, id) {
  const novel = db.get('novels', id)
  if (!novel || novel.userId !== userId || novel.deletedAt) throw notFound('Novel')
  return novel
}

export function ownChapter(userId, id) {
  const chapter = db.get('chapters', id)
  if (!chapter || chapter.userId !== userId || chapter.deletedAt) throw notFound('Chapter')
  ownNovel(userId, chapter.novelId)
  return chapter
}

export function ownCharacter(userId, id) {
  const character = db.get('characters', id)
  if (!character || character.userId !== userId || character.deletedAt) throw notFound('Character')
  ownNovel(userId, character.novelId)
  return character
}

export function ownNote(userId, id) {
  const note = db.get('notes', id)
  if (!note || note.userId !== userId || note.deletedAt) throw notFound('Note')
  if (note.novelId) ownNovel(userId, note.novelId)
  return note
}

export function ownRelation(userId, id) {
  const relation = db.get('relations', id)
  if (!relation || relation.userId !== userId) throw notFound('Relation')
  ownNovel(userId, relation.novelId)
  return relation
}

export const isActiveNovel = (userId, novelId) => {
  const novel = db.get('novels', novelId)
  return Boolean(novel && novel.userId === userId && !novel.deletedAt)
}
