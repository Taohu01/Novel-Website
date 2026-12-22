import { useState } from 'react'
import { reducedMotion } from './motion'

let nextKey = 1
const isGhost = (entry) => 'ghost' in entry

// Rows of an editable list that open when added and close when removed.
// The data itself has no ids and a removed row leaves it at once: this hook only keeps a stable key
// per row, plus a short-lived "ghost" copy of a removed row so it can close on screen. Ghosts are
// rendered inert (no focus, no clicks, hidden from screen readers).
//   items: [{ key, row, index, entering, leaving }]   index is the row's place in the data, -1 for a ghost
//   drop(index, event): call next to the change that removes the row from the data
//   Mark the element around one list and its add button with data-row-group, the remove buttons with
//   data-row-remove and the add button with data-row-add (rowProps marks the live rows).
export function useRowMotion(rows) {
  const [state, setState] = useState(() => ({ list: rows.map(() => ({ key: nextKey++ })), fresh: [] }))
  let { list, fresh } = state
  const live = list.filter((entry) => !isGhost(entry)).length
  if (live !== rows.length) {
    // Rows were added (or the list was replaced): new ones go at the end.
    if (rows.length > live) {
      const added = Array.from({ length: rows.length - live }, () => ({ key: nextKey++ }))
      list = [...list, ...added]
      fresh = [...fresh, ...added.map((entry) => entry.key)]
    } else {
      const gone = new Set(
        list
          .filter((entry) => !isGhost(entry))
          .slice(rows.length)
          .map((entry) => entry.key),
      )
      list = list.filter((entry) => !gone.has(entry.key))
    }
    setState({ list, fresh })
  }

  const finish = (key) => setState((s) => (s.list.some((entry) => entry.key === key) ? { ...s, list: s.list.filter((entry) => entry.key !== key) } : s))

  function drop(index, event) {
    const entry = list.filter((e) => !isGhost(e))[index]
    if (!entry) return
    // Keyboard and mouse both leave the cursor on the button that was pressed, and it is about to go:
    // move it to the remove button that takes its place, else the one before, else "Add".
    const group = event?.currentTarget.closest('[data-row-group]')
    if (group && document.activeElement === event.currentTarget) {
      requestAnimationFrame(() => {
        const buttons = group.querySelectorAll('[data-row-live] [data-row-remove]')
        const target = buttons[Math.min(index, buttons.length - 1)] ?? group.querySelector('[data-row-add]')
        target?.focus({ preventScroll: true })
      })
    }
    const animate = !reducedMotion()
    const ghost = rows[index]
    setState((s) => ({
      fresh: s.fresh.filter((key) => key !== entry.key),
      list: animate ? s.list.map((e) => (e.key === entry.key ? { ...e, ghost } : e)) : s.list.filter((e) => e.key !== entry.key),
    }))
    if (animate) setTimeout(() => finish(entry.key), 600) // in case animationend never comes (hidden tab)
  }

  const liveKeys = list.filter((entry) => !isGhost(entry)).map((entry) => entry.key)
  const items = list.map((entry) => {
    const leaving = isGhost(entry)
    const index = liveKeys.indexOf(entry.key)
    return { key: entry.key, row: leaving ? entry.ghost : rows[index], index, leaving, entering: fresh.includes(entry.key) }
  })

  return { items, drop, finish }
}

// Props for the element that is one row (an li or a tr).
export const rowProps = ({ leaving, entering, key }, finish, className = '') => ({
  className: `${className} ${leaving ? 'row-leave' : entering ? 'row-enter' : ''}`,
  inert: leaving,
  'data-row-live': leaving ? undefined : '',
  onAnimationEnd: leaving ? () => finish(key) : undefined,
})
