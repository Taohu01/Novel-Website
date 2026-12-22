import { useEffect, useState } from 'react'

const QUIET_MS = 900

// A computed figure whose changed digits rise into place (number pop-in).
// Only the characters that differ from the last value move, and only when the change comes after a
// pause: while someone types, the figure it feeds just follows along instead of flickering on every key.
// The first value shown never animates.
export default function Figure({ children, className = '' }) {
  const text = String(children)
  const [seen, setSeen] = useState({ text, prev: null, calm: true })
  let { prev } = seen
  if (text !== seen.text) {
    prev = seen.calm ? seen.text : null
    setSeen({ text, prev, calm: false })
  }
  useEffect(() => {
    const timer = setTimeout(() => setSeen((s) => (s.calm ? s : { ...s, calm: true })), QUIET_MS)
    return () => clearTimeout(timer)
  }, [text])

  const chars = [...text]
  const before = prev === null ? null : [...prev]
  let moved = 0
  return (
    // One label for screen readers, so the number is read whole and not digit by digit.
    <span role="img" aria-label={text} className={`figure ${className}`}>
      {chars.map((char, i) => {
        const place = chars.length - 1 - i // counted from the right, so 1,234 → 1,235 moves one digit
        const changed = before !== null && before[before.length - 1 - place] !== char
        return (
          <span
            key={`${place}:${char}`}
            aria-hidden="true"
            className={changed ? 'digit-pop' : undefined}
            style={changed ? { '--i': Math.min(moved++, 4) } : undefined}
          >
            {char}
          </span>
        )
      })}
    </span>
  )
}
