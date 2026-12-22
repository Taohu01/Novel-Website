import { Plus, X } from 'lucide-react'
import { useState } from 'react'
import { flushSync } from 'react-dom'
import { formatMoney, MAX_ROWS } from '../lib/money'

const cell = 'w-full min-w-0 rounded-md bg-ledger-cell px-2.5 py-1.5 text-ink outline-none placeholder:text-ink/40 focus:ring-2 focus:ring-mint'

export function TextCell({ label, className = '', ...props }) {
  return <input aria-label={label} title={label} className={`${cell} ${className}`} {...props} />
}

// What was typed as plain digits: "1,234", "฿1,234" and Thai digits are all fine. Anything else ("-500", "1e13",
// letters) gives null: dropping only the odd characters would quietly turn it into another number.
function digits(text) {
  const plain = text.replace(/[,\s฿]/g, '').replace(/[๐-๙]/g, (d) => '๐๑๒๓๔๕๖๗๘๙'.indexOf(d))
  return /[^\d.]/.test(plain) ? null : plain
}

// A number that reads "12,345" at rest and turns into plain digits while it is being typed.
// Blank stays blank (null), so an empty cell is not mistaken for a real 0.
export function NumberCell({ label, value, onChange, max = 1e12, className = '', placeholder = '0' }) {
  const [draft, setDraft] = useState(null) // what is being typed, or null when not editing

  // Swapping "12,345" for "12345" drops the browser's selection, so select again after the swap:
  // tabbing into a cell and typing then replaces the number, like in a spreadsheet.
  function startEditing(e) {
    const input = e.currentTarget
    flushSync(() => setDraft(value === null ? '' : String(value)))
    input.select()
  }

  function type(e) {
    const next = digits(e.target.value)
    if (next === null) return
    if (next === '') {
      setDraft('')
      return onChange(null)
    }
    const number = Number(next === '.' ? 0 : next)
    if (Number.isNaN(number) || number > max) return // "1.2.3" or too big: ignore the key
    setDraft(next)
    onChange(number)
  }

  return (
    <input
      aria-label={label}
      title={label}
      inputMode="decimal"
      autoComplete="off"
      placeholder={placeholder}
      value={draft ?? (value === null ? '' : formatMoney(value))}
      onFocus={startEditing}
      // Refused before it goes in, so what was selected stays selected.
      onBeforeInput={(e) => digits(e.data ?? '') === null && e.preventDefault()}
      onChange={type}
      onBlur={() => setDraft(null)}
      className={`${cell} text-right tabular-nums ${className}`}
    />
  )
}

// `count` is how many rows there are: the server refuses more than MAX_ROWS.
export function AddRow({ children, count, onClick }) {
  const full = count >= MAX_ROWS
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={full}
      data-row-add=""
      className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-ledger-cell/85 hover:bg-white/10 hover:text-ledger-cell focus-visible:outline-ledger-cell disabled:pointer-events-none disabled:opacity-60"
    >
      <Plus size={14} /> {children}
      {full && ` (${MAX_ROWS}/${MAX_ROWS})`}
    </button>
  )
}

// The next row moves up under the pointer, so the second half of a double click would remove that one too.
let lastRemove = { time: -Infinity, x: 0, y: 0 }
function isRepeat({ detail, timeStamp: time, clientX: x, clientY: y }) {
  if (detail === 0) return false // keyboard
  const last = lastRemove
  lastRemove = { time, x, y }
  return time - last.time < 500 && Math.hypot(x - last.x, y - last.y) < 8
}

export function RemoveRow({ label, onClick }) {
  return (
    <button
      type="button"
      onClick={(e) => !isRepeat(e) && onClick(e)}
      onKeyDown={(e) => e.repeat && e.preventDefault()} // a held Enter removes one row, not all of them
      title={label}
      aria-label={label}
      data-row-remove=""
      className="flex size-7 shrink-0 items-center justify-center rounded-md text-ledger-cell/60 hover:bg-white/10 hover:text-ledger-cell focus-visible:outline-ledger-cell"
    >
      <X size={14} />
    </button>
  )
}
