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
  Minimize2,
  Minus,
  MoveRight,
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
  bounds,
  carried,
  COLORS,
  copies,
  createConnector,
  createElement,
  fit,
  fits,
  hasText,
  LIMITS,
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
  viewFor,
} from '../../lib/board'
import SaveStatus from '../SaveStatus'
import { BoardContext } from './context'
import { editorNode, nodeTypes, toEdge } from './nodes'

// The board over the whole screen: every tool, shortcut and gesture lives here.
// Mouse: drag on empty board selects, the wheel moves the view, Ctrl + wheel zooms. Touch: one finger moves the view, two zoom.

const MARGIN = 72 // kept clear around the board when everything is fitted on screen
const EXTENT = [
  [-LIMITS.coord, -LIMITS.coord],
  [LIMITS.coord, LIMITS.coord],
]
const COPIED = 'application/x-kafe-board'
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
const ARROW_CHOICES = [
  { value: 'none', label: 'No arrow head', icon: Minus },
  { value: 'end', label: 'Arrow at the end', icon: MoveRight },
  { value: 'both', label: 'Arrows at both ends', icon: Spline },
]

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
  const tinted = els.filter((e) => e.type !== 'image' && e.type !== 'text')
  const worded = els.filter((e) => e.type !== 'image' && e.type !== 'frame')
  const one = (list, key) => (list.every((x) => x[key] === list[0][key]) ? list[0][key] : null)
  const color = tinted.length ? one(tinted, 'color') : null
  const size = worded.length ? one(worded, 'size') : null
  const linesOnly = els.length === 0
  const arrow = linesOnly ? one(cons, 'arrow') : null

  return (
    <div role="toolbar" aria-label="Selection" className="board-panel board-selection rise-in absolute top-3 left-1/2 z-10 flex max-w-[calc(100%-1.5rem)] -translate-x-1/2 items-center overflow-x-auto p-1">
      {tinted.length > 0 && (
        <>
          {COLORS.map((c) => (
            <button key={c} type="button" data-color={c} onClick={() => on.color(c)} aria-pressed={color === c} aria-label={`Colour: ${c}`} title={c} className="board-swatch" />
          ))}
          <Rule />
        </>
      )}
      {worded.length > 0 && (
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
          <button type="button" onClick={() => on.stack('front')} className="board-tool" aria-label="Bring to front" title="Bring to front">
            <BringToFront size={18} />
          </button>
          <button type="button" onClick={() => on.stack('back')} className="board-tool" aria-label="Send to back" title="Send to back">
            <SendToBack size={18} />
          </button>
          {els.length === 2 && (
            <button type="button" onClick={on.connect} className="board-tool" aria-label="Connect these two" title="Connect these two">
              <Spline size={18} />
            </button>
          )}
          <button type="button" onClick={on.duplicate} className="board-tool" aria-label="Duplicate" title="Duplicate (Ctrl+D)">
            <Copy size={18} />
          </button>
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
      <button type="button" onClick={on.remove} className="board-tool hover:text-danger" aria-label="Delete" title="Delete (Del)">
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
  const now = useRef({ doc, sel, selEls, tool })
  useEffect(() => {
    now.current = { doc, sel, selEls, tool }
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
      if (!el || !hasText(el.type)) return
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
    select()
  }

  function duplicate() {
    const picked = pick(now.current.doc, now.current.sel.els)
    if (!picked.elements.length) return
    const made = copies(picked.elements, picked.connectors, 24, 24)
    addAll(made.elements, made.connectors)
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
    }),
    [edit, commit],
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
      return { ...moved, elements: moved.elements.map((e) => (sizes.has(e.id) ? fit({ ...e, w: sizes.get(e.id).width, h: sizes.get(e.id).height }) : e)) }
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

  function copy(event, cut) {
    const picked = pick(now.current.doc, now.current.sel.els)
    if (!picked.elements.length) return
    event.clipboardData.setData(
      'text/plain',
      picked.elements
        .map((e) => e.text)
        .filter(Boolean)
        .join('\n'),
    )
    event.clipboardData.setData(COPIED, JSON.stringify(picked))
    event.preventDefault()
    pastes.current = 0
    if (cut) removeSelected()
  }

  function paste(event) {
    const data = event.clipboardData
    event.preventDefault()
    const at = centre()
    if (data.files.length) return addPictures([...data.files], at)
    const step = 24 * pastes.current
    const copied = readCopied(data.getData(COPIED))
    if (copied) {
      const b = bounds(copied.elements)
      const made = copies(copied.elements, copied.connectors, at.x - (b.x + b.w / 2) + step, at.y - (b.y + b.h / 2) + step)
      if (addAll(made.elements, made.connectors)) pastes.current += 1
      return
    }
    const text = data.getData('text/plain').trim().slice(0, LIMITS.text)
    if (text && addAll([createElement('sticky', { x: at.x + step, y: at.y + step }, { text })])) pastes.current += 1
  }

  function onKeyDown(event) {
    if (event.defaultPrevented || event.isComposing || isTyping(event.target)) return
    const { doc, sel, selEls, tool } = now.current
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
    else if (mod && letter('A'))
      select(
        doc.elements.map((e) => e.id),
        doc.connectors.map((c) => c.id),
      )
    else if (mod && letter('D')) duplicate()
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
    } else if (event.key.length === 1 && event.key !== ' ' && selEls.length === 1 && !sel.cons.size && hasText(selEls[0].type)) {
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
      if (isTyping(e.target)) return
      if (e.type === 'paste') handlers.current.paste(e)
      else handlers.current.copy(e, e.type === 'cut')
    }
    document.addEventListener('keydown', key)
    document.addEventListener('keyup', keyUp)
    for (const type of ['copy', 'cut', 'paste']) document.addEventListener(type, clip)
    screen.current.focus({ preventScroll: true })
    return () => {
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

      <div ref={canvas} className={`board-canvas ${dropping ? 'is-drop' : ''}`}>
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
          Scroll to move · Ctrl + scroll to zoom · Space + drag to pan
        </p>
      </div>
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
