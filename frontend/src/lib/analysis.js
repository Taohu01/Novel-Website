// Talks to /api/analysis (our backend, which talks to Ollama) and reads the model's answer.
import { auth } from './auth'

const BASE = import.meta.env.VITE_API_BASE_URL || '/api'

class AnalysisError extends Error {
  constructor(code, detail = '') {
    super(detail || code)
    this.code = code
  }
}

// Posts to /analysis/explain or /analysis/chat and calls onEvent for each line of the reply:
//   { type: 'start' } · { type: 'thinking' } · { type: 'text', text } · { type: 'done', reason }
// Rejects with an error carrying `code` (see FAILURES in backend/src/routes/analysis.js).
export async function streamAnswer(path, body, { signal, onEvent }) {
  const headers = { 'Content-Type': 'application/json' }
  const token = await auth.getToken()
  if (token) headers.Authorization = `Bearer ${token}`

  let res
  try {
    res = await fetch(`${BASE}/analysis/${path}`, { method: 'POST', headers, signal, body: JSON.stringify(body) })
  } catch (err) {
    if (err.name === 'AbortError') throw err
    throw new AnalysisError('network')
  }
  if (!res.ok) {
    const json = await res.json().catch(() => null)
    throw new AnalysisError(json?.code || (res.status === 400 ? 'invalid' : 'unknown'), json?.error)
  }

  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let pending = ''
  let finished = false
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    pending += decoder.decode(value, { stream: true })
    const lines = pending.split('\n')
    pending = lines.pop()
    for (const line of lines) {
      if (!line.trim()) continue
      const event = JSON.parse(line)
      if (event.type === 'error') throw new AnalysisError(event.code || 'unknown', event.error)
      if (event.type === 'done') finished = true
      onEvent(event)
    }
  }
  if (!finished) throw new AnalysisError('incomplete')
}

// ---------- Showing the answer ----------
// Models answer in loose Markdown. It is read into a small tree and drawn as React text
// nodes: paragraphs, lists and bold. Nothing the model writes is ever used as HTML.

const BULLET = /^\s*[-*•]\s+(.*)$/
const NUMBERED = /^\s*\d{1,2}[.)]\s+(.*)$/
const HEADING = /^\s*#{1,6}\s+(.*)$/

// "a **b** c" -> [{ text: 'a ' }, { text: 'b', bold: true }, { text: ' c' }]
// A ** that is still open (the rest has not arrived yet) stays bold to the end of the line.
function inline(line) {
  return line
    .split('**')
    .map((part, i) => ({ text: part.replace(/[*`]/g, ''), bold: i % 2 === 1 }))
    .filter((run) => run.text)
}

export function parseAnswer(text) {
  const blocks = []
  let open = null
  const push = (type, runs) => {
    if (!runs.length) return
    if (open?.type !== type) blocks.push((open = { type, items: [] }))
    open.items.push(runs)
  }
  for (const line of text.split('\n')) {
    if (!line.trim()) {
      open = null
      continue
    }
    const heading = line.match(HEADING)
    const bullet = line.match(BULLET)
    const numbered = line.match(NUMBERED)
    const runs = inline(heading ? heading[1] : line)
    // "## Title", or a line that is bold from end to end, is a small heading of its own.
    if (heading || (!bullet && !numbered && runs.length === 1 && runs[0].bold)) {
      open = null
      push('heading', runs)
      open = null
    } else if (bullet) push('list', inline(bullet[1]))
    else if (numbered) push('steps', inline(numbered[1]))
    else if (open?.type === 'text') open.items[open.items.length - 1].push({ text: ' ' }, ...runs)
    else {
      open = null
      push('text', runs)
    }
  }
  return blocks
}

const segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('th', { granularity: 'word' }) : null

// Thai has no spaces between words, so "one word at a time" needs a real word breaker.
export const words = (text) => (segmenter ? Array.from(segmenter.segment(text), (s) => s.segment) : text.split(/(\s+)/))
