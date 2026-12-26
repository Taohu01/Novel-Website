import { Check, ChevronRight } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'

// The board's right-click menu. It is given a place on screen and a list of items (menus.js):
// { label, icon, keys, run, disabled, hint, danger, checked, items } or { rule: true } for a line between groups.
// `items` on an item is its submenu. The keyboard works as in any menu: arrows, Home and End, Right and
// Left for a submenu, Enter, the first letters of a label, Esc. Hovering an item moves the focus to it,
// so there is only ever one lit row.

const EDGE = 8 // kept clear of the sides of the screen
const OPEN = 110 // a submenu waits this long under the pointer before it opens or closes
const TRAVEL = 320 // …and this long while the pointer is on its way to the open one
const fits = (n, size, max) => Math.max(EDGE, Math.min(n, max - EDGE - size))

// Is the pointer, moving from `from` to `to`, on its way to `box`? It may cross other rows to get there.
function heading(from, to, box) {
  if (!from || !box) return false
  const r = box.getBoundingClientRect()
  const side = r.left >= from.x ? r.left : r.right <= from.x ? r.right : null
  if (side === null) return false
  const part = (to.x - from.x) / (side - from.x)
  if (!(part > 0)) return false
  const y = from.y + (to.y - from.y) / part
  return y >= r.top - 40 && y <= r.bottom + 40
}

function Item({ item, index, open, onHover, onPick }) {
  const Icon = item.icon
  const radio = item.checked !== undefined
  return (
    <button
      type="button"
      role={radio ? 'menuitemradio' : 'menuitem'}
      aria-checked={radio ? item.checked : undefined}
      aria-disabled={item.disabled || undefined}
      aria-haspopup={item.items ? 'menu' : undefined}
      aria-expanded={item.items ? open : undefined}
      tabIndex={-1}
      data-index={index}
      data-danger={item.danger ? '' : undefined}
      className="board-menu-item"
      onPointerMove={(e) => onHover(e, index)}
      onClick={(e) => onPick(item, index, e)}
    >
      <Icon size={16} aria-hidden="true" />
      <span className="min-w-0 flex-1 truncate">{item.label}</span>
      {item.hint && <span className="board-menu-hint">{item.hint}</span>}
      {item.keys && !item.hint && <kbd className="board-menu-keys">{item.keys}</kbd>}
      {item.checked && <Check size={15} aria-hidden="true" className="text-accent" />}
      {item.items && <ChevronRight size={15} aria-hidden="true" className="board-menu-more" />}
    </button>
  )
}

function Items({ items, open, onHover, onPick }) {
  return items.map((item, index) =>
    item.rule ? (
      <div key={index} role="separator" className="board-menu-rule" />
    ) : (
      <Item key={index} item={item} index={index} open={open === index} onHover={onHover} onPick={onPick} />
    ),
  )
}

export default function BoardMenu({ menu, onPick, onClose, onGone }) {
  const { items, closing } = menu
  const layer = useRef(null)
  const root = useRef(null)
  const sub = useRef(null)
  const [open, setOpen] = useState(null) // which item's submenu is showing
  const enter = useRef(false) // the submenu was opened from the keyboard: the focus goes into it
  const point = useRef(null) // where the pointer last was
  const plan = useRef({}) // the submenu change that is waiting: { want, quick, timer }
  const typed = useRef({ text: '', at: 0 })
  const pressed = useRef(null) // where the pointer pressed the row that was chosen
  const parent = (index) => root.current.querySelector(`[data-index="${index}"]`)

  // Placed before it is seen: at the pointer, turned around where the screen ends.
  useLayoutEffect(() => {
    const box = root.current
    const { offsetWidth: w, offsetHeight: h } = box
    const left = fits(menu.x + w > innerWidth - EDGE ? menu.x - w : menu.x, w, innerWidth)
    const top = fits(menu.y + h > innerHeight - EDGE && menu.y - h >= EDGE ? menu.y - h : menu.y, h, innerHeight)
    box.style.left = `${left}px`
    box.style.top = `${top}px`
    box.style.setProperty('--origin', `${top < menu.y ? 'bottom' : 'top'} ${left < menu.x ? 'right' : 'left'}`)
    const first = menu.keyboard ? box.querySelector('.board-menu-item') : box
    first.focus({ preventScroll: true })
  }, [menu.x, menu.y, menu.keyboard])

  // A submenu opens beside its row, on the other side when there is no room, and under the row on a narrow screen.
  useLayoutEffect(() => {
    const box = sub.current
    if (!box) return
    const r = parent(open).getBoundingClientRect()
    const { offsetWidth: w, offsetHeight: h } = box
    let left = r.right - 4
    let top = r.top - 7
    let origin = 'top left'
    if (left + w > innerWidth - EDGE) {
      left = r.left - w + 4
      origin = 'top right'
    }
    if (left < EDGE) {
      left = fits(r.left + 14, w, innerWidth)
      top = r.bottom + 2
      origin = 'top left'
    }
    box.style.left = `${left}px`
    box.style.top = `${fits(top, h, innerHeight)}px`
    box.style.setProperty('--origin', origin)
    if (enter.current) box.querySelector('.board-menu-item').focus({ preventScroll: true })
    enter.current = false
  }, [open])

  useEffect(() => {
    if (closing) {
      // A double-click on a row is one press of it: the second half, which would land on the board under the row, is stopped on its way.
      const at = closing === 'picked' && pressed.current
      const stop = (e) => {
        if (e.button !== 0 || Math.hypot(e.clientX - at.x, e.clientY - at.y) > 8) return
        e.stopPropagation()
        e.preventDefault()
      }
      const kinds = at ? ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click', 'dblclick'] : []
      for (const kind of kinds) window.addEventListener(kind, stop, true)
      const timer = setTimeout(onGone, at ? 450 : 140)
      return () => {
        clearTimeout(timer)
        for (const kind of kinds) window.removeEventListener(kind, stop, true)
      }
    }
    const outside = (e) => !layer.current.contains(e.target) && onClose()
    const away = () => onClose()
    document.addEventListener('pointerdown', outside, true)
    document.addEventListener('wheel', outside, { capture: true, passive: true })
    window.addEventListener('resize', away)
    window.addEventListener('blur', away)
    return () => {
      document.removeEventListener('pointerdown', outside, true)
      document.removeEventListener('wheel', outside, { capture: true })
      window.removeEventListener('resize', away)
      window.removeEventListener('blur', away)
    }
  }, [closing, onClose, onGone])
  useEffect(() => () => clearTimeout(plan.current.timer), [])

  function show(index, viaKeys = false) {
    clearTimeout(plan.current.timer)
    plan.current = {}
    enter.current = viaKeys && index !== null
    setOpen(index)
  }

  function pick(item, index, e) {
    if (item.disabled || closing) return
    pressed.current = e.detail ? { x: e.clientX, y: e.clientY } : null
    if (item.items) show(index, true)
    else onPick(item)
  }

  function hover(e, index) {
    if (closing) return
    if (document.activeElement !== e.currentTarget) e.currentTarget.focus({ preventScroll: true })
    const from = point.current
    point.current = { x: e.clientX, y: e.clientY }
    const want = items[index].items && !items[index].disabled ? index : null
    if (want === open) return show(open)
    // On the way to the open submenu the pointer crosses other rows: they wait for it to stop.
    const quick = !(open !== null && heading(from, point.current, sub.current))
    if (quick && plan.current.quick && plan.current.want === want) return
    clearTimeout(plan.current.timer)
    plan.current = { want, quick, timer: setTimeout(() => show(want), quick ? OPEN : TRAVEL) }
  }

  function onKeyDown(e) {
    e.stopPropagation() // while the menu is open the board's own shortcuts rest
    const list = e.target.closest('[role=menu]')
    if (!list) return
    const inSub = list === sub.current
    const rows = [...list.querySelectorAll('.board-menu-item')]
    const at = rows.indexOf(document.activeElement)
    const go = (n) => rows[(n + rows.length) % rows.length].focus({ preventScroll: true })
    const leave = () => {
      parent(open).focus({ preventScroll: true })
      show(null)
    }
    const item = !inSub && at >= 0 ? items[rows[at].dataset.index] : null
    // By position on the keyboard, so the first letter of a label is found on a Thai layout too.
    const letter = /^Key[A-Z]$/.test(e.code) ? e.code[3].toLowerCase() : e.key.length === 1 ? e.key.toLowerCase() : ''

    if (e.key === 'ArrowDown') go(at + 1)
    else if (e.key === 'ArrowUp') go(at < 0 ? -1 : at - 1)
    else if (e.key === 'Home') go(0)
    else if (e.key === 'End') go(-1)
    else if (e.key === 'ArrowRight' && item?.items && !item.disabled) show(Number(rows[at].dataset.index), true)
    else if (e.key === 'ArrowLeft' && inSub) leave()
    else if (e.key === 'Escape') {
      if (inSub) leave()
      else onClose()
    } else if (e.key === 'Tab') onClose()
    else if (letter && letter !== ' ' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const now = performance.now()
      const text = (now - typed.current.at < 600 ? typed.current.text : '') + letter
      typed.current = { text, at: now }
      // The same letter again goes on to the next row that starts with it.
      const again = [...text].every((c) => c === letter)
      const from = again ? at + 1 : Math.max(at, 0)
      const found = [...rows.slice(from), ...rows.slice(0, from)].find((row) => row.textContent.toLowerCase().startsWith(again ? letter : text))
      found?.focus({ preventScroll: true })
    } else return
    e.preventDefault()
  }

  return (
    <div ref={layer} className="board-menu-layer" data-closing={closing ? '' : undefined} onKeyDown={onKeyDown}>
      <div ref={root} role="menu" aria-label={menu.label} tabIndex={-1} className="board-panel board-menu">
        <Items items={items} open={open} onHover={hover} onPick={pick} />
      </div>
      {open !== null && (
        <div ref={sub} role="menu" aria-label={items[open].label} tabIndex={-1} className="board-panel board-menu" onPointerMove={() => show(open)}>
          <Items items={items[open].items} onHover={(e) => !closing && e.currentTarget.focus({ preventScroll: true })} onPick={pick} />
        </div>
      )}
    </div>
  )
}
