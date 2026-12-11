import { db } from './db.js'

// Daily writing log: words *added* per day (deleting text never lowers it).

export const localDate = (date = new Date()) => date.toLocaleDateString('sv-SE') // YYYY-MM-DD, server time zone

export function logWords(userId, delta) {
  if (!(delta > 0)) return
  const date = localDate()
  const row = db.find('writingLog', (r) => r.userId === userId && r.date === date)
  if (row) {
    row.words += delta
    db.touch()
  } else {
    db.insert('writingLog', { userId, date, words: delta })
  }
}

export function writingStats(userId, days = 30) {
  const byDate = new Map(db.list('writingLog', (r) => r.userId === userId).map((r) => [r.date, r.words]))

  const history = []
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date()
    d.setDate(d.getDate() - i)
    const date = localDate(d)
    history.push({ date, words: byDate.get(date) ?? 0 })
  }

  // A streak survives until the end of today: count back from today, or from
  // yesterday when nothing has been written yet today.
  let streak = 0
  const cursor = new Date()
  if (!byDate.get(localDate(cursor))) cursor.setDate(cursor.getDate() - 1)
  while (byDate.get(localDate(cursor)) > 0) {
    streak++
    cursor.setDate(cursor.getDate() - 1)
  }

  // Lifetime and this-month totals of words added (for levels and the month sprint).
  const month = localDate().slice(0, 7)
  let lifetimeWords = 0
  let monthWords = 0
  for (const [date, words] of byDate) {
    lifetimeWords += words
    if (date.startsWith(month)) monthWords += words
  }

  // Every day with words, for the month-by-month calendar.
  const writtenDays = [...byDate].map(([date, words]) => ({ date, words }))

  return { today: byDate.get(localDate()) ?? 0, streak, history, writtenDays, lifetimeWords, monthWords }
}
