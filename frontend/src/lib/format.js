const number = new Intl.NumberFormat()
const relative = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' })
const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })

export const formatNumber = (n) => number.format(n || 0)

export const plural = (n, word) => `${formatNumber(n)} ${n === 1 ? word : `${word}s`}`

export const formatWords = (n) => plural(n, 'word')

export const formatDateTime = (iso) => dateTime.format(new Date(iso))

export function timeAgo(iso) {
  const seconds = (Date.parse(iso) - Date.now()) / 1000
  const units = [
    ['year', 31536000],
    ['month', 2592000],
    ['week', 604800],
    ['day', 86400],
    ['hour', 3600],
    ['minute', 60],
  ]
  for (const [unit, size] of units) {
    if (Math.abs(seconds) >= size) return relative.format(Math.round(seconds / size), unit)
  }
  return 'just now'
}

// Stable colour for things without a picture (novel covers, character avatars).
const PALETTE = ['#2f5d8a', '#7a4f2a', '#3f6b4b', '#7b3f5e', '#5a5290', '#8a6a1f', '#2f6f73', '#8a3b32']
export function colorFor(text = '') {
  let hash = 0
  for (const char of text) hash = (hash * 31 + char.codePointAt(0)) | 0
  return PALETTE[Math.abs(hash) % PALETTE.length]
}

export const initials = (text = '') =>
  text
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => [...part][0] ?? '')
    .join('')
    .toUpperCase() || '?'
