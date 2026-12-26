import { Background, BackgroundVariant, ConnectionMode, ReactFlow, ReactFlowProvider, SelectionMode, useReactFlow, useViewport } from '@xyflow/react'
import {
  BringToFront,
  Circle,
  CircleAlert,
  Copy,
  Diamond,
  Frame,
  ImagePlus,
  LoaderCircle,
  LockOpen,
  Minimize2,
  Minus,
  Plus,
  RectangleHorizontal,
  Redo2,
  Scan,
  SendToBack,
  Spline,
  Squircle,
  StickyNote,
  Trash2,
  Type,
  Undo2,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { api } from '../../lib/api'
import {
  add,
  align,
  applyStyle,
  bounds,
  carried,
  COLORS,
  COPIED_ATTR,
  copiedHtml,
  copiedText,
  copies,
  createConnector,
  createElement,
  fit,
  fits,
  hasText,
  LIMITS,
  mark,
  move,
  nudge,
  patchConnectors,
  patchElements,
  pick,
  PICTURE_BYTES,
  PICTURE_TYPES,
  pictureSize,
  readCopied,
  remove,
  restack,
  room,
  styleOf,
  tinted,
  viewFor,
  worded,
} from '../../lib/board'
import SaveStatus from '../SaveStatus'
import BoardMenu from './BoardMenu'
import BoardPopover from './BoardPopover'
import { BoardContext } from './context'
import { ARROW_CHOICES, boardMenu, connectorMenu, elementMenu } from './menus'
import { editorNode, nodeTypes, toEdge } from './nodes'

// The board over the whole screen: every tool, shortcut and gesture lives here.
// Mouse: drag on empty board selects, the wheel moves the view, Ctrl + wheel zooms, the right button opens the menu
// (or drags the view). Touch: one finger moves the view, two zoom, a finger held still opens the menu.

const MARGIN = 72 // kept clear around the board when everything is fitted on screen
const EXTENT = [
  [-LIMITS.coord, -LIMITS.coord],
  [LIMITS.coord, LIMITS.coord],
]
const HOLD = 500 // how long a finger rests on the board before the menu opens
const FULL = `The board is full (${LIMITS.elements} elements, ${LIMITS.connectors} connectors at most). Remove something first.`
const NONE = { els: new Set(), cons: new Set() }

const TOOLS = [
  { key: 'sticky', label: 'Sticky note', icon: StickyNote, make: { type: 'sticky' } },
  { key: 'text', label: 'Text', icon: Type, make: { type: 'text' } },
  { key: 'rect', label: 'Rectangle', icon: RectangleHorizontal, make: { type: 'shape', shape: 'rect' } },
  { key: 'round', label: 'Rounded rectangle', icon: Squircle, make: { type: 'shape', shape: 'round' } },
  { key: 'ellipse', label: 'Ellipse', icon: Circle, make: { type: 'shape', shape: 'ellipse' } },
  { key: 'diamond', label: 'Diamond', icon: Diamond, make: { type: 'shape', shape: 'diamond' } },
  { key: 'frame', label: 'Frame', icon: Frame, make: { type: 'frame' } },
]
const SIZE_NAME = { s: 'small', m: 'medium', l: 'large' }

function readView(key) {
  try {
    const v = JSON.parse(localStorage.getItem(key))
    return [v?.x, v?.y, v?.zoom].every(Number.isFinite) && v.zoom > 0 ? { x: v.x, y: v.y, zoom: v.zoom } : null
  } catch {
    return null
  }
}

const pickFrom = (set, picks) => {
  const next = new Set(set)
  for (const p of picks) {
    if (p.selected) next.add(p.id)
    else next.delete(p.id)
  }
  return next
}

const measure = (file) =>
  createImageBitmap(file).then(
    (bitmap) => {
      const size = pictureSize(bitmap.width, bitmap.height)
      bitmap.close()
      return size
    },
    () => {
      throw new Error('it could not be read as a picture.')
    },
  )

const isTyping = (target) => Boolean(target?.closest?.('input, textarea, select, [contenteditable]'))

// On a phone two fingers zoom, so only "fit" is offered there.
function Zoom({ motion, onFit }) {
  const rf = useReactFlow()
  const { zoom } = useViewport()
  const duration = motion ? 200 : 0
  const percent = Math.round(zoom * 100)
  return (
    <>
      <span className="hidden sm:contents">
        <button type="button" onClick={() => rf.zoomOut({ duration })} className="board-tool" aria-label="Zoom out" title="Zoom out">
          <Minus size={18} />
        </button>
        <button
          type="button"
          onClick={() => rf.zoomTo(1, { duration })}
          className="h-10 w-14 rounded-lg text-xs font-medium text-muted tabular-nums transition-colors hover:bg-ink/5 hover:text-ink"
          aria-label={`Zoom is ${percent}%. Set to 100%`}
          title="Set zoom to 100%"
        >
          {percent}%
        </button>
        <button type="button" onClick={() => rf.zoomIn({ duration })} className="board-tool" aria-label="Zoom in" title="Zoom in">
          <Plus size={18} />
        </button>
      </span>
      <button type="button" onClick={() => onFit(duration)} className="board-tool" aria-label="Fit everything on screen" title="Fit everything on screen">
        <Scan size={18} />
      </button>
    </>
  )
}

function Rule() {
  return <span aria-hidden="true" className="board-rule mx-1 h-6 w-px" />
}

// The row of choices for whatever is selected.
function SelectionBar({ els, cons, labelRef, on }) {
  const free = els.filter((e) => !e.locked) // what is locked keeps its look and its place
  const coloured = free.filter((e) => tinted(e.type))
  const sized = free.filter((e) => worded(e.type))
  const one = (list, key) => (list.every((x) => x[key] === list[0][key]) ? list[0][key] : null)
  const color = coloured.length ? one(coloured, 'color') : null
  const size = sized.length ? one(sized, 'size') : null
  const linesOnly = els.length === 0
  const arrow = linesOnly ? one(cons, 'arrow') : null

  return (
    <div role="toolbar" aria-label="Selection" className="board-panel board-selection rise-in absolute top-3 left-1/2 z-10 flex max-w-[calc(100%-1.5rem)] -translate-x-1/2 items-center overflow-x-auto p-1">
      {coloured.length > 0 && (
        <>
          {COLORS.map((c) => (
            <button key={c} type="button" data-color={c} onClick={() => on.color(c)} aria-pressed={color === c} aria-label={`Colour: ${c}`} title={c} className="board-swatch" />
          ))}
          <Rule />
        </>
      )}
      {sized.length > 0 && (
        <>
          {['s', 'm', 'l'].map((s, i) => (
            <button key={s} type="button" onClick={() => on.size(s)} aria-pressed={size === s} aria-label={`Text size: ${SIZE_NAME[s]}`} title={`Text: ${SIZE_NAME[s]}`} className="board-tool">
              <span aria-hidden="true" className="font-serif leading-none font-semibold" style={{ fontSize: 13 + i * 4 }}>
                A
              </span>
            </button>
          ))}
          <Rule />
        </>
      )}
      {els.length > 0 && (
        <>
          {free.length > 0 && (
            <>
              <button type="button" onClick={() => on.stack('front')} className="board-tool" aria-label="Bring to front" title="Bring to front">
                <BringToFront size={18} />
              </button>
              <button type="button" onClick={() => on.stack('back')} className="board-tool" aria-label="Send to back" title="Send to back">
                <SendToBack size={18} />
              </button>
            </>
          )}
          {els.length === 2 && (
            <button type="button" onClick={on.connect} className="board-tool" aria-label="Connect these two" title="Connect these two">
              <Spline size={18} />
            </button>
          )}
          <button type="button" onClick={on.duplicate} className="board-tool" aria-label="Duplicate" title="Duplicate (Ctrl+D)">
            <Copy size={18} />
          </button>
          {free.length < els.length && (
            <button type="button" onClick={on.unlock} className="board-tool" aria-label="Unlock" title="Unlock (Alt+Shift+L)">
              <LockOpen size={18} />
            </button>
          )}
        </>
      )}
      {linesOnly && (
        <>
          {ARROW_CHOICES.map(({ value, label, icon: Icon }) => (
            <button key={value} type="button" onClick={() => on.arrow(value)} aria-pressed={arrow === value} aria-label={label} title={label} className="board-tool">
              <Icon size={18} />
            </button>
          ))}
          {cons.length === 1 && (
            <input
              ref={labelRef}
              value={cons[0].label}
              maxLength={LIMITS.label}
              onChange={(e) => on.label(e.target.value)}
              onBlur={on.commit}
              onKeyDown={(e) => !e.nativeEvent.isComposing && (e.key === 'Enter' || e.key === 'Escape') && e.currentTarget.blur()}
              placeholder="Label"
              aria-label="Connector label"
              className="input mx-1 h-9 w-40 shrink-0"
            />
          )}
        </>
      )}
      <Rule />
      <button type="button" onClick={on.remove} disabled={!free.length && !cons.length} className="board-tool hover:text-danger" aria-label="Delete" title="Delete (Del)">
        <Trash2 size={18} />
      </button>
    </div>
  )
}

function Editor({ board, status, trouble, viewKey, motion, onClose }) {
  const { doc, edit, commit } = board
  const rf = useReactFlow()
  const screen = useRef(null)
  const canvas = useRef(null)
  const files = useRef(null)
  const labelField = useRef(null)
  const carry = useRef(null) // what the frames being dragged take along
  const pastes = useRef(0)
  const shelf = useRef(null) // what was last copied here, for when the browser will not show its clipboard
  const reading = useRef(false)
  const press = useRef(null) // the right button, or a finger, that went down and has not moved: { x, y, target, timer }
  const pressedAt = useRef(0)
  const held = useRef(null) // where a resting finger opened the menu
  const lifted = useRef(0) // …and when it came up again
  const back = useRef(null) // what had the focus before the menu opened
  const menus = useRef(0)
  const [menu, setMenu] = useState(null) // the right-click menu: { key, x, y, keyboard, label, items, closing: 'picked' | 'left' }
  const [note, setNote] = useState(null) // the box for a link, comment or alternative text: { kind, id, value, max, rect }
  const [style, setStyle] = useState(null) // the look taken by "Copy style"
  const [sel, setSel] = useState(NONE)
  const [editingId, setEditingId] = useState(null)
  const [tool, setTool] = useState(null) // the element waiting to be placed
  const [busy, setBusy] = useState(0) // pictures on their way up
  const [message, setMessage] = useState('')
  const [dropping, setDropping] = useState(false)
  const [view] = useState(() => readView(viewKey))

  const selEls = useMemo(() => doc.elements.filter((e) => sel.els.has(e.id)), [doc.elements, sel.els])
  const selCons = useMemo(() => doc.connectors.filter((c) => sel.cons.has(c.id)), [doc.connectors, sel.cons])
  const solo = selEls.length === 1 && selCons.length === 0

  // Event listeners outlive a render; they read the latest state from here.
  const now = useRef({ doc, sel, selEls, tool, style, menu })
  useEffect(() => {
    now.current = { doc, sel, selEls, tool, style, menu }
  })

  const select = useCallback((els = [], cons = []) => setSel({ els: new Set(els), cons: new Set(cons) }), [])
  const fitAll = (duration = 0) => {
    const r = canvas.current.getBoundingClientRect()
    rf.setViewport(viewFor(now.current.doc.elements, r.width, r.height, Math.min(MARGIN, r.width / 8)), { duration })
  }
  const centre = () => {
    const r = canvas.current.getBoundingClientRect()
    return rf.screenToFlowPosition({ x: r.left + r.width / 2, y: r.top + r.height / 2 })
  }

  const nodes = useMemo(
    () => doc.elements.map((el, index) => editorNode(el, index, sel.els.has(el.id), editingId === el.id, solo && sel.els.has(el.id))),
    [doc.elements, sel.els, editingId, solo],
  )
  const edges = useMemo(() => doc.connectors.map((c) => toEdge(c, sel.cons.has(c.id))), [doc.connectors, sel.cons])

  function addAll(elements, connectors = []) {
    if (!fits(now.current.doc, elements, connectors)) {
      setMessage(FULL)
      return false
    }
    edit((d) => (fits(d, elements, connectors) ? add(d, elements, connectors) : d), true)
    select(
      elements.map((e) => e.id),
      elements.length ? [] : connectors.map((c) => c.id),
    )
    return true
  }

  const startEdit = useCallback(
    (id) => {
      const el = now.current.doc.elements.find((e) => e.id === id)
      if (!el || !hasText(el.type) || el.locked) return
      select([id])
      setEditingId(id)
    },
    [select],
  )
  // These two are handed to every element and connector by the library: a new function on each
  // render would draw all of them again on every step of a drag.
  const onNodeDoubleClick = useCallback((_event, node) => startEdit(node.id), [startEdit])
  const onEdgeDoubleClick = useCallback(() => requestAnimationFrame(() => labelField.current?.focus()), [])

  function place(make, at) {
    const el = createElement(make.type, at, make.shape ? { shape: make.shape } : {})
    if (!addAll([el])) return
    setTool(null)
    if (make.type !== 'frame') setEditingId(el.id)
  }

  function removeSelected() {
    const { sel } = now.current
    if (!sel.els.size && !sel.cons.size) return
    edit((d) => remove(d, sel.els, sel.cons), true)
    select(now.current.selEls.filter((e) => e.locked).map((e) => e.id)) // what is locked stays, and stays selected
  }

  function duplicate() {
    const picked = pick(now.current.doc, now.current.sel.els)
    if (!picked.elements.length) return
    const made = copies(picked.elements, picked.connectors, 24, 24)
    addAll(made.elements, made.connectors)
  }

  function copyStyle() {
    const { selEls } = now.current
    if (selEls.length === 1 && selEls[0].type !== 'image') setStyle(styleOf(selEls[0]))
  }

  function pasteStyle() {
    const { sel, style } = now.current
    if (style && sel.els.size) edit((d) => applyStyle(d, sel.els, style), true)
  }

  function stack(to) {
    const { sel } = now.current
    if (sel.els.size) edit((d) => restack(d, sel.els, to), true)
  }

  function toggleLock() {
    const { sel, selEls } = now.current
    if (!selEls.length) return
    const lock = !selEls.every((e) => e.locked)
    setEditingId(null)
    edit((d) => mark(d, sel.els, 'locked', lock), true)
  }

  function selectAll() {
    const { doc } = now.current
    select(
      doc.elements.map((e) => e.id),
      doc.connectors.map((c) => c.id),
    )
  }

  function connectTwo() {
    const [a, b] = now.current.selEls
    if (a && b) addAll([], [createConnector(a, b)])
  }

  async function addPictures(list, at) {
    setMessage('')
    let placed = 0
    for (const file of list) {
      const name = file.name || 'The picture'
      if (!PICTURE_TYPES.includes(file.type)) {
        setMessage(`${name} was not added: only PNG, JPG, WebP and GIF pictures can go on the board.`)
        continue
      }
      if (file.size > PICTURE_BYTES) {
        setMessage(`${name} was not added: it is larger than 5 MB.`)
        continue
      }
      if (room(now.current.doc).elements < 1) {
        setMessage(FULL)
        break
      }
      setBusy((n) => n + 1)
      try {
        const size = await measure(file)
        const { url } = await api.upload(file)
        if (addAll([createElement('image', { x: at.x + placed * 24, y: at.y + placed * 24 }, { url, ...size })])) placed += 1
      } catch (err) {
        setMessage(`${name} was not added: ${err.message}`)
      } finally {
        setBusy((n) => n - 1)
      }
    }
  }

  // The box for an element's link, comment or alternative text (BoardPopover). A comment's mark on the element opens it too.
  const nodeOf = (id) => screen.current.querySelector(`.react-flow__node[data-id="${CSS.escape(id)}"]`)
  const openNote = useCallback(
    (id, kind) => {
      const { doc } = now.current
      const el = doc.elements.find((e) => e.id === id)
      const node = nodeOf(id)
      if (!el || !node || (el.locked && kind !== 'comment') || (kind === 'alt' && el.type !== 'image')) return
      const had = el[kind] ?? ''
      // A comment and alternative text count towards the text the whole board may hold.
      const max = kind === 'link' ? LIMITS.link : Math.min(LIMITS[kind], had.length + Math.max(0, room(doc).text))
      select([id])
      setEditingId(null)
      setNote({ kind, id, value: had, max, rect: node.getBoundingClientRect() })
    },
    [select],
  )
  const noteOn = (kind) => now.current.selEls.length === 1 && openNote(now.current.selEls[0].id, kind)
  function closeNote(refocus = true) {
    if (refocus) (nodeOf(note.id) ?? screen.current).focus({ preventScroll: true })
    setNote(null)
  }
  function saveNote(value) {
    edit((d) => mark(d, new Set([note.id]), note.kind, value), true)
    closeNote()
  }

  // What the elements themselves call (BoardParts). Stable, so a change to the board does not draw every element again.
  const forElements = useMemo(
    () => ({
      // The whole board has a cap on text too: what would go over it is not taken.
      write: (id, text) =>
        edit((d) => {
          const el = d.elements.find((e) => e.id === id)
          return el ? patchElements(d, new Set([id]), { text: text.slice(0, Math.min(LIMITS.text, el.text.length + Math.max(0, room(d).text))) }) : d
        }),
      grow: (id, h) => edit((d) => patchElements(d, new Set([id]), { h })),
      endEdit: () => {
        setEditingId(null)
        commit()
      },
      commit,
      note: openNote,
    }),
    [edit, commit, openNote],
  )

  function onNodesChange(changes) {
    const picks = []
    const positions = new Map()
    const sizes = new Map()
    for (const c of changes) {
      if (c.type === 'select') picks.push(c)
      else if (c.type === 'position' && c.position) positions.set(c.id, c.position)
      else if (c.type === 'dimensions' && c.setAttributes && c.dimensions) sizes.set(c.id, c.dimensions)
    }
    if (picks.length) setSel((s) => ({ ...s, els: pickFrom(s.els, picks) }))
    if (!positions.size && !sizes.size) return
    const along = sizes.size ? undefined : (carry.current ?? undefined)
    edit((d) => {
      const moved = positions.size ? move(d, positions, along) : d
      if (!sizes.size) return moved
      return { ...moved, elements: moved.elements.map((e) => (sizes.has(e.id) && !e.locked ? fit({ ...e, w: sizes.get(e.id).width, h: sizes.get(e.id).height }) : e)) }
    })
  }

  function onEdgesChange(changes) {
    const picks = changes.getByType('select')
    if (picks.length) setSel((s) => ({ ...s, cons: pickFrom(s.cons, picks) }))
  }

  function onConnect({ source, target, sourceHandle, targetHandle }) {
    const from = doc.elements.find((e) => e.id === source)
    const to = doc.elements.find((e) => e.id === target)
    if (from && to && from !== to) addAll([], [createConnector(from, to, { fromSide: sourceHandle, toSide: targetHandle })])
  }

  // Ctrl+C and Ctrl+X. The words go as plain text for other programs, the elements inside ordinary HTML (lib/board.js).
  function copy(event, cut) {
    const picked = pick(now.current.doc, now.current.sel.els)
    if (!picked.elements.length) return
    event.clipboardData.setData('text/plain', copiedText(picked))
    event.clipboardData.setData('text/html', copiedHtml(picked))
    event.preventDefault()
    shelf.current = picked
    pastes.current = 0
    if (cut) removeSelected()
  }

  // From the menu there is no copy event: the clipboard is written to directly, or else the event is asked for.
  async function copyFromMenu() {
    const picked = pick(now.current.doc, now.current.sel.els)
    if (!picked.elements.length) return
    const blob = (text, type) => new Blob([text], { type })
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'text/html': blob(copiedHtml(picked), 'text/html'), 'text/plain': blob(copiedText(picked), 'text/plain') })])
    } catch {
      if (!document.execCommand('copy')) setMessage('The browser did not allow copying. Paste still works on this board; press Ctrl+C to copy for other programs.')
    }
    shelf.current = picked
    pastes.current = 0
  }

  // What came off the clipboard: pictures, elements copied from a board, or plain words for a sticky note.
  // `at` is the place it was asked for. Without one it lands in the middle of the view, each paste a step aside.
  function pasteData({ files, html, text }, at) {
    const here = at ?? centre()
    if (files.length) return addPictures(files, here)
    const step = at ? 0 : 24 * pastes.current
    const holder = html.includes(COPIED_ATTR) && new DOMParser().parseFromString(html, 'text/html').querySelector(`[${COPIED_ATTR}]`)
    const copied = holder && readCopied(holder.getAttribute(COPIED_ATTR))
    if (copied) {
      const b = bounds(copied.elements)
      const made = copies(copied.elements, copied.connectors, here.x - (b.x + b.w / 2) + step, here.y - (b.y + b.h / 2) + step)
      if (addAll(made.elements, made.connectors)) pastes.current += 1
      return
    }
    const words = text.trim().slice(0, LIMITS.text)
    if (words && addAll([createElement('sticky', { x: here.x + step, y: here.y + step }, { text: words })])) pastes.current += 1
  }

  function paste(event) {
    const data = event.clipboardData
    event.preventDefault()
    pasteData({ files: [...data.files], html: data.getData('text/html'), text: data.getData('text/plain') })
  }

  // From the menu the clipboard has to be asked for, and the browser may refuse. What was last copied on
  // this board is used then, unless something else may have been copied since (see where the shelf is emptied).
  async function pasteFromMenu(at) {
    setMessage('')
    let got = { files: [], html: '', text: '' }
    reading.current = true
    try {
      for (const item of await navigator.clipboard.read()) {
        const picture = item.types.find((type) => PICTURE_TYPES.includes(type)) ?? item.types.find((type) => type.startsWith('image/'))
        if (picture) got.files.push(new File([await item.getType(picture)], `picture.${picture.slice(6)}`, { type: picture }))
        if (item.types.includes('text/html')) got.html = await (await item.getType('text/html')).text()
        if (item.types.includes('text/plain')) got.text = await (await item.getType('text/plain')).text()
      }
    } catch {
      got = shelf.current && { files: [], html: copiedHtml(shelf.current), text: '' }
    }
    reading.current = false
    if (got) pasteData(got, at)
    else setMessage('The browser did not let the board read the clipboard. Press Ctrl+V to paste.')
  }

  // ---------- The right-click menu ----------
  const closeMenu = useCallback((picked) => {
    setMenu((m) => (m && !m.closing ? { ...m, closing: picked === true ? 'picked' : 'left' } : m))
    // The focus goes back to where it was, unless it has already gone somewhere else.
    if (!screen.current.querySelector('.board-menu-layer')?.contains(document.activeElement)) return
    const to = back.current?.isConnected && back.current !== document.body ? back.current : screen.current
    to.focus({ preventScroll: true })
  }, [])
  const dropMenu = useCallback(() => setMenu((m) => (m?.closing ? null : m)), [])

  const act = {
    copy: copyFromMenu,
    copyStyle,
    paste: pasteFromMenu,
    pasteStyle,
    duplicate,
    remove: removeSelected,
    stack,
    align: (how) => edit((d) => align(d, now.current.sel.els, how), true),
    note: noteOn,
    lock: toggleLock,
    arrow: (arrow) => edit((d) => patchConnectors(d, now.current.sel.cons, { arrow }), true),
    label: () => requestAnimationFrame(() => labelField.current?.focus()),
    sticky: (at) => place({ type: 'sticky' }, at ?? centre()),
    selectAll,
    fit: () => fitAll(motion ? 200 : 0),
  }

  // `target` is the element or connector it was opened on. One that is not selected becomes the selection;
  // one among several selected keeps them all; the empty board clears it. From the keyboard it is for what is selected.
  function openMenu(x, y, target = {}, keyboard = false) {
    const { doc, style, menu } = now.current
    let { sel } = now.current
    const within = target.el ? sel.els.has(target.el) : target.con ? sel.cons.has(target.con) : keyboard || !(sel.els.size || sel.cons.size)
    if (!within) {
      sel = { els: new Set(target.el ? [target.el] : []), cons: new Set(target.con ? [target.con] : []) }
      setSel(sel)
    }
    const els = doc.elements.filter((e) => sel.els.has(e.id))
    const cons = doc.connectors.filter((c) => sel.cons.has(c.id))
    const facts = { doc, els, cons, style, act, at: keyboard ? null : rf.screenToFlowPosition({ x, y }) }
    const [label, items] = els.length ? ['Element', elementMenu(facts)] : cons.length ? ['Connector', connectorMenu(facts)] : ['Board', boardMenu(facts)]
    if (!menu || menu.closing) back.current = document.activeElement
    menus.current += 1
    setMenu({ key: menus.current, x, y, keyboard, label, items })
  }

  const targetOf = (node) => {
    const el = node.closest('.react-flow__node')?.dataset.id
    return el ? { el } : { con: node.closest('.react-flow__edge')?.dataset.id }
  }

  // The right button also drags the view, so the menu waits for it to come up where it went down.
  // A finger that rests on the board opens it too; one that moves is panning or dragging something.
  function onPointerDown(e) {
    pressedAt.current = performance.now()
    held.current = null
    clearTimeout(press.current?.timer)
    press.current = null
    const finger = e.pointerType === 'touch'
    if ((finger ? !e.isPrimary : e.button !== 2) || !e.target.closest('.react-flow') || isTyping(e.target)) return
    const p = { x: e.clientX, y: e.clientY, target: e.target }
    if (finger) {
      p.timer = setTimeout(() => {
        press.current = null
        held.current = p
        openMenu(p.x, p.y, targetOf(p.target))
      }, HOLD)
    }
    press.current = p
  }

  function onPointerMove(e) {
    const far = (p, by) => Math.hypot(e.clientX - p.x, e.clientY - p.y) > by
    if (held.current && now.current.menu && far(held.current, 24)) closeMenu() // the finger went on to pan after all
    const p = press.current
    if (!p || !far(p, e.pointerType === 'touch' ? 10 : 4)) return
    clearTimeout(p.timer)
    press.current = null
  }

  function onPointerUp(e) {
    const p = press.current
    if (!p) return
    clearTimeout(p.timer)
    press.current = null
    if (e.type === 'pointerup' && e.pointerType !== 'touch') openMenu(p.x, p.y, targetOf(p.target))
  }

  // A finger lifting from the menu it opened has not clicked the board, nor finished a double-click on it.
  function swallow(e) {
    const time = performance.now()
    if (e.type === 'click' && held.current) {
      held.current = null
      lifted.current = time
    } else if (time - lifted.current > 500) return
    e.stopPropagation()
  }

  // The browser's own menu stays for text fields and the toolbars. On the board this is left with the
  // keyboard (the Menu key, Shift+F10) and Ctrl + click on a Mac: the right button and a finger are dealt with above.
  function onContextMenu(e) {
    const on = e.target
    if (isTyping(on) || (on !== e.currentTarget && !on.closest('.react-flow, .board-menu-layer'))) return
    e.preventDefault()
    if (e.button === 2 || held.current || e.nativeEvent.pointerType === 'touch' || on.closest('.board-menu-layer')) return
    const target = targetOf(on)
    if (performance.now() - pressedAt.current < 600) return openMenu(e.clientX, e.clientY, target)
    const id = target.el ?? target.con ?? now.current.selEls[0]?.id ?? [...now.current.sel.cons][0]
    const box = canvas.current.getBoundingClientRect()
    const r = (id && canvas.current.querySelector(`[data-id="${CSS.escape(id)}"]`)?.getBoundingClientRect()) || box
    const inside = (n, min, max) => Math.min(Math.max(n, min + 8), max - 8)
    openMenu(inside(r.left + r.width / 2, box.left, box.right), inside(r.top + r.height / 2, box.top, box.bottom), target, true)
  }

  function onKeyDown(event) {
    if (event.defaultPrevented || event.isComposing || isTyping(event.target)) return
    const { sel, selEls, tool } = now.current
    const mod = event.ctrlKey || event.metaKey
    // By position on the keyboard, so the shortcuts work while typing Thai.
    const letter = (l) => event.code === `Key${l}` || event.key.toLowerCase() === l.toLowerCase()
    const onButton = Boolean(event.target.closest?.('button, a'))

    if (event.key === 'Escape') {
      if (tool) setTool(null)
      else if (sel.els.size || sel.cons.size) select()
      else onClose()
    } else if (mod && letter('Z')) {
      if (event.shiftKey) board.redo()
      else board.undo()
    } else if (mod && letter('Y')) board.redo()
    else if (mod && letter('A')) selectAll()
    else if (mod && letter('D')) duplicate()
    else if (mod && event.altKey && letter('C')) copyStyle()
    else if (mod && event.altKey && letter('V')) pasteStyle()
    else if (mod && event.altKey && letter('N')) noteOn('comment')
    else if (mod && letter('K')) noteOn('link')
    else if (mod && event.code === 'BracketRight') stack(event.altKey ? 'front' : 'forward')
    else if (mod && event.code === 'BracketLeft') stack(event.altKey ? 'back' : 'backward')
    else if (event.altKey && event.shiftKey && !mod && letter('L')) toggleLock()
    else if (mod || event.altKey) return // copy, cut and paste arrive as their own events
    else if (event.key === 'Delete' || event.key === 'Backspace') removeSelected()
    else if (event.key.startsWith('Arrow')) {
      if (!sel.els.size) return
      const step = event.shiftKey ? 10 : 1
      const dx = event.key === 'ArrowLeft' ? -step : event.key === 'ArrowRight' ? step : 0
      const dy = event.key === 'ArrowUp' ? -step : event.key === 'ArrowDown' ? step : 0
      edit((d) => nudge(d, sel.els, dx, dy))
    } else if (event.key === 'Enter') {
      if (onButton) return
      const focused = event.target.closest?.('.react-flow__node')?.dataset.id
      if (tool) place(tool.make, centre())
      else if (focused && !(sel.els.size === 1 && sel.els.has(focused))) select([focused])
      else if (selEls.length === 1 && hasText(selEls[0].type)) startEdit(selEls[0].id)
      else return
    } else if (event.key.length === 1 && event.key !== ' ' && selEls.length === 1 && !sel.cons.size && hasText(selEls[0].type) && !selEls[0].locked) {
      // Typing on a selected element starts writing in it. The field takes the focus before the
      // browser delivers the character, so the key that was pressed lands in it (an input method too).
      flushSync(() => startEdit(selEls[0].id))
      return
    } else return
    event.preventDefault()
  }

  const handlers = useRef(null)
  useEffect(() => {
    handlers.current = { onKeyDown, copy, paste }
  })
  useEffect(() => {
    const key = (e) => handlers.current.onKeyDown(e)
    const keyUp = (e) => e.key.startsWith('Arrow') && commit()
    const clip = (e) => {
      if (isTyping(e.target)) {
        if (e.type !== 'paste') shelf.current = null // something else is on the clipboard now
        return
      }
      if (e.type === 'paste') handlers.current.paste(e)
      else handlers.current.copy(e, e.type === 'cut')
    }
    document.addEventListener('keydown', key)
    document.addEventListener('keyup', keyUp)
    for (const type of ['copy', 'cut', 'paste']) document.addEventListener(type, clip)
    // …or may be, once another window has been used (asking for the clipboard can itself take the focus for a moment).
    const elsewhere = () => !reading.current && (shelf.current = null)
    window.addEventListener('blur', elsewhere)
    screen.current.focus({ preventScroll: true })
    return () => {
      window.removeEventListener('blur', elsewhere)
      document.removeEventListener('keydown', key)
      document.removeEventListener('keyup', keyUp)
      for (const type of ['copy', 'cut', 'paste']) document.removeEventListener(type, clip)
    }
  }, [commit])

  const onEmptyBoard = (event) => Boolean(event.target.classList?.contains('react-flow__pane'))
  const hasFiles = (event) => [...event.dataTransfer.types].includes('Files')
  const toFlow = (event) => rf.screenToFlowPosition({ x: event.clientX, y: event.clientY })
  const editing = doc.elements.some((e) => e.id === editingId) ? editingId : null

  return (
    <div
      ref={screen}
      tabIndex={-1}
      data-tool={tool ? '' : undefined}
      className="board-editor flex min-h-0 flex-1 flex-col outline-none"
      onContextMenu={onContextMenu}
      onDragOver={(e) => {
        if (!hasFiles(e)) return
        e.preventDefault()
        setDropping(true)
      }}
      onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget) && setDropping(false)}
      onDrop={(e) => {
        if (!hasFiles(e)) return
        e.preventDefault()
        setDropping(false)
        addPictures([...e.dataTransfer.files], toFlow(e))
      }}
    >
      <header className="relative z-10 flex h-14 shrink-0 items-center gap-1 border-b border-line bg-surface px-2 sm:px-4">
        <h2 className="mr-2 hidden font-serif text-lg font-semibold sm:block">Board</h2>
        {status && <SaveStatus status={status} />}
        {busy > 0 && (
          <span role="status" className="fade-in ml-2 inline-flex items-center gap-1 text-xs whitespace-nowrap text-muted">
            <LoaderCircle size={14} className="animate-spin" />
            {busy === 1 ? 'Adding a picture…' : `Adding ${busy} pictures…`}
          </span>
        )}
        <span className="ml-auto" />
        <button type="button" onClick={board.undo} disabled={!board.canUndo} className="board-tool" aria-label="Undo" title="Undo (Ctrl+Z)">
          <Undo2 size={18} />
        </button>
        <button type="button" onClick={board.redo} disabled={!board.canRedo} className="board-tool" aria-label="Redo" title="Redo (Ctrl+Shift+Z)">
          <Redo2 size={18} />
        </button>
        <Rule />
        <Zoom motion={motion} onFit={fitAll} />
        <Rule />
        <button type="button" onClick={onClose} className="btn btn-secondary h-10 min-w-10 px-2.5 sm:px-3.5" aria-label="Close board" title="Close board (Esc)">
          <Minimize2 size={16} />
          <span className="hidden sm:inline">Close</span>
        </button>
      </header>
      {trouble && <div className="relative z-10 empty:hidden sm:px-4 sm:pt-3">{trouble}</div>}

      <div
        ref={canvas}
        className={`board-canvas ${dropping ? 'is-drop' : ''}`}
        onPointerDownCapture={onPointerDown}
        onPointerMoveCapture={onPointerMove}
        onPointerUpCapture={onPointerUp}
        onPointerCancelCapture={onPointerUp}
        onClickCapture={swallow}
        onDoubleClickCapture={swallow}
      >
        <div role="toolbar" aria-label="Add to the board" aria-orientation="vertical" className="board-panel absolute bottom-3 left-1/2 z-10 flex -translate-x-1/2 gap-0.5 p-1 sm:top-1/2 sm:bottom-auto sm:left-3 sm:translate-x-0 sm:-translate-y-1/2 sm:flex-col">
          {TOOLS.map((t) => (
            <button
              key={t.key}
              type="button"
              // Pressing a tool that is already waiting puts the element in the middle of the view: the way in for the keyboard.
              onClick={() => (tool?.key === t.key ? place(t.make, centre()) : setTool(t))}
              aria-pressed={tool?.key === t.key}
              aria-label={t.label}
              title={t.label}
              className="board-tool"
            >
              <t.icon size={19} />
            </button>
          ))}
          <button type="button" onClick={() => files.current.click()} className="board-tool" aria-label="Picture" title="Picture (or drop / paste one)">
            <ImagePlus size={19} />
          </button>
          <input
            ref={files}
            type="file"
            multiple
            accept={PICTURE_TYPES.join(',')}
            className="hidden"
            onChange={(e) => {
              const list = [...e.target.files]
              e.target.value = ''
              addPictures(list, centre())
            }}
          />
        </div>

        {(selEls.length > 0 || selCons.length > 0) && !editing && (
          <SelectionBar
            els={selEls}
            cons={selCons}
            labelRef={labelField}
            on={{
              color: (color) => edit((d) => patchElements(d, sel.els, { color }), true),
              size: (size) => edit((d) => patchElements(d, sel.els, { size }), true),
              stack: (to) => edit((d) => restack(d, sel.els, to), true),
              arrow: (arrow) => edit((d) => patchConnectors(d, sel.cons, { arrow }), true),
              label: (label) => edit((d) => patchConnectors(d, sel.cons, { label })),
              commit: commit,
              unlock: () => edit((d) => mark(d, sel.els, 'locked', false), true),
              connect: connectTwo,
              duplicate,
              remove: removeSelected,
            }}
          />
        )}

        <BoardContext.Provider value={forElements}>
          <ReactFlow
            id="board-editor"
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            onConnectStart={() => screen.current.classList.add('is-connecting')}
            onConnectEnd={() => screen.current.classList.remove('is-connecting')}
            isValidConnection={(c) => c.source !== c.target}
            onNodeDragStart={(_e, _node, dragged) => (carry.current = carried(now.current.doc.elements, new Set(dragged.map((n) => n.id))))}
            onNodeDragStop={() => {
              carry.current = null
              commit()
            }}
            onNodeDoubleClick={onNodeDoubleClick}
            onEdgeDoubleClick={onEdgeDoubleClick}
            // The library only reports clicks on the empty board for a mouse; a click on the wrapper covers a finger too.
            onClick={(e) => {
              if (!onEmptyBoard(e)) return
              if (tool) place(tool.make, toFlow(e))
              else select()
            }}
            onDoubleClick={(e) => onEmptyBoard(e) && place({ type: 'sticky' }, toFlow(e))}
            onMoveEnd={(_e, viewport) => {
              try {
                localStorage.setItem(viewKey, JSON.stringify(viewport))
              } catch {
                // The view is simply not remembered.
              }
            }}
            defaultViewport={view ?? undefined}
            onInit={() => !view && fitAll()}
            minZoom={0.1}
            maxZoom={3}
            nodeExtent={EXTENT}
            connectionMode={ConnectionMode.Loose}
            selectionMode={SelectionMode.Partial}
            selectionOnDrag
            selectionKeyCode={null}
            multiSelectionKeyCode={['Shift', 'Meta', 'Control']}
            deleteKeyCode={null}
            panOnDrag={[1, 2]}
            panOnScroll
            zoomOnDoubleClick={false}
            elevateNodesOnSelect={false}
            elevateEdgesOnSelect={false}
            zIndexMode="manual"
            defaultMarkerColor={null}
            disableKeyboardA11y
          >
            <Background variant={BackgroundVariant.Dots} gap={22} size={1.5} color="var(--color-line)" />
          </ReactFlow>
        </BoardContext.Provider>

        {doc.elements.length === 0 && !tool && (
          <div className="fade-in pointer-events-none absolute inset-0 z-[5] flex flex-col items-center justify-center gap-2 px-8 text-center">
            <h3 className="font-serif text-2xl font-semibold">A blank board</h3>
            <p className="max-w-xs text-sm text-muted">Double-click anywhere for a sticky note, or pick a tool. Pictures can be dropped or pasted in.</p>
          </div>
        )}

        <div aria-live="polite" className="pointer-events-none absolute inset-x-3 bottom-16 z-10 flex flex-col items-center gap-2 sm:bottom-4">
          {tool && (
            <p className="board-panel rise-in px-3 py-1.5 text-xs text-muted">
              Click the board to place the {tool.label.toLowerCase()}. Press the tool again to put it in the middle, Esc to cancel.
            </p>
          )}
          {message && (
            <p role="alert" className="board-panel rise-in pointer-events-auto flex max-w-md items-center gap-2 py-1.5 pr-1.5 pl-3 text-sm">
              <CircleAlert size={16} className="shrink-0 text-danger" />
              <span className="min-w-0 flex-1">{message}</span>
              <button type="button" onClick={() => setMessage('')} className="board-tool" aria-label="Dismiss">
                <X size={16} />
              </button>
            </p>
          )}
        </div>
        <p className="pointer-events-none absolute right-4 bottom-3 z-[5] hidden text-xs text-muted lg:block">
          Scroll to move · Ctrl + scroll to zoom · Space + drag to pan · Right-click for more
        </p>
      </div>

      {menu && (
        <BoardMenu
          key={menu.key}
          menu={menu}
          onPick={(item) => {
            closeMenu(true)
            item.run()
          }}
          onClose={closeMenu}
          onGone={dropMenu}
        />
      )}
      {note && <BoardPopover key={`${note.kind}:${note.id}`} note={note} onSave={saveNote} onClose={closeNote} />}
    </div>
  )
}

export default function BoardEditor(props) {
  return (
    <ReactFlowProvider>
      <Editor {...props} />
    </ReactFlowProvider>
  )
}
