import { ConnectionMode, ReactFlow } from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import '../../board.css'
import { CircleAlert, Maximize2, Shapes } from 'lucide-react'
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { api } from '../../lib/api'
import { history, record, redo, undo, viewFor } from '../../lib/board'
import { reducedMotion } from '../../lib/motion'
import { useAutosave } from '../../lib/useAutosave'
import SaveStatus from '../SaveStatus'
import { ErrorMessage } from '../ui'
import BoardEditor from './BoardEditor'
import { nodeTypes, toEdge, toNode } from './nodes'

// The board on /notes. On the page it is a small read-only view of everything on it; pressing it
// opens the editor over the whole screen (?board=open, so the browser's Back button closes it).
//
// The board is saved as a whole with the revision it was based on. If another tab saved in between,
// the server answers 409 and nothing is overwritten: this copy stays on screen and the person chooses.
// Whatever could not be saved is also kept in localStorage, so a refresh or a crash does not lose it.

const PREVIEW_MARGIN = 28 // room around the board in the small view, and for a frame's title above it
const BOX = 'board board-box h-[286px] sm:h-[266px]' // the size of the "No notes yet" box it replaced

// `doc` is what is on screen; `hist` holds the recorded steps around it (lib/board.js).
function reducer(state, action) {
  switch (action.type) {
    case 'load':
      return { doc: action.doc, hist: history(action.doc) }
    case 'edit': {
      const doc = action.fn(state.doc)
      if (doc === state.doc && !action.commit) return state
      return { doc, hist: action.commit ? record(state.hist, doc) : state.hist }
    }
    case 'commit':
      return { ...state, hist: record(state.hist, state.doc) }
    case 'undo': {
      const hist = undo(record(state.hist, state.doc))
      return { doc: hist.doc, hist }
    }
    case 'redo': {
      if (state.doc !== state.hist.doc) return state
      const hist = redo(state.hist)
      return { doc: hist.doc, hist }
    }
    default:
      return state
  }
}

// The server lists the fields of an element in its own order, so the order is left out of the comparison.
const contents = (doc) => JSON.stringify([doc.elements, doc.connectors].map((list) => list.map((item) => Object.entries(item).sort(([a], [b]) => (a < b ? -1 : 1)))))
const sameBoard = (a, b) => contents(a) === contents(b)

function useBoard(userId) {
  const draftKey = `board_draft:${userId}`
  const [state, dispatch] = useReducer(reducer, null)
  const [loadError, setLoadError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [conflict, setConflict] = useState(null) // { rev: the server's revision } while the two copies differ
  const [problem, setProblem] = useState(null) // { text, stuck } while saving fails for another reason
  const rev = useRef(0) // the revision this copy is based on
  const acked = useRef(null) // the document the server is known to hold
  const live = useRef(null)
  const inConflict = useRef(false)
  const doc = state?.doc
  useEffect(() => {
    live.current = doc ?? null
  }, [doc])

  const stash = useCallback(
    (doc) => {
      try {
        localStorage.setItem(draftKey, JSON.stringify({ rev: rev.current, elements: doc.elements, connectors: doc.connectors }))
      } catch {
        // Storage is full or blocked: the board still lives on this page.
      }
    },
    [draftKey],
  )
  const unstash = useCallback(() => localStorage.removeItem(draftKey), [draftKey])

  const adopt = useCallback((server) => {
    const doc = { elements: server.elements, connectors: server.connectors }
    rev.current = server.rev
    acked.current = doc
    inConflict.current = false
    setConflict(null)
    setProblem(null)
    dispatch({ type: 'load', doc })
  }, [])

  // Always sends what is on screen now, so a save that was queued before a reload or an undo cannot bring old work back.
  const { status, schedule, flush } = useAutosave(async () => {
    const doc = live.current
    if (!doc || doc === acked.current) return
    if (inConflict.current) return stash(doc)
    try {
      const saved = await api.put('/board', { rev: rev.current, ...doc })
      rev.current = saved.rev
      acked.current = doc
      setProblem(null)
      unstash()
    } catch (err) {
      stash(doc)
      if (err.status === 409) {
        inConflict.current = true
        setConflict({ rev: err.data?.rev ?? 0 })
        return
      }
      setProblem({ text: err.message, stuck: err.status === 400 || err.status === 413 })
      throw err
    }
  }, 800)

  const receive = useCallback(
    (server) => {
      let draft = null
      try {
        draft = JSON.parse(localStorage.getItem(draftKey))
      } catch {
        // not a draft
      }
      adopt(server)
      if (!Array.isArray(draft?.elements) || !Array.isArray(draft.connectors) || sameBoard(draft, server)) return unstash()
      // Work that never reached the server comes back. If the server has moved on since, the person chooses.
      dispatch({ type: 'load', doc: { elements: draft.elements, connectors: draft.connectors } })
      if (draft.rev !== server.rev) {
        rev.current = draft.rev
        inConflict.current = true
        setConflict({ rev: server.rev })
      }
    },
    [adopt, draftKey, unstash],
  )

  useEffect(() => {
    let stale = false
    api.get('/board').then(
      (server) => !stale && receive(server),
      (err) => !stale && setLoadError(err.message),
    )
    return () => {
      stale = true
    }
  }, [receive, attempt])

  useEffect(() => {
    if (doc && doc !== acked.current) schedule({})
  }, [doc, schedule])

  // Leaving with something unsaved: keep it for the next visit.
  useEffect(() => {
    const keep = () => {
      if (live.current && live.current !== acked.current) stash(live.current)
    }
    window.addEventListener('pagehide', keep)
    return () => {
      window.removeEventListener('pagehide', keep)
      keep()
    }
  }, [stash])

  // A tab left open would save its old copy and be refused. Coming back to it with nothing unsaved fetches the current board.
  useEffect(() => {
    if (status !== 'saved' || conflict) return
    async function refresh() {
      if (document.visibilityState !== 'visible' || !live.current || live.current !== acked.current) return
      const before = live.current
      const fresh = await api.get('/board').catch(() => null)
      if (fresh && fresh.rev !== rev.current && live.current === before) adopt(fresh)
    }
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [status, conflict, adopt])

  const edit = useCallback((fn, commit = false) => dispatch({ type: 'edit', fn, commit }), [])
  const commit = useCallback(() => dispatch({ type: 'commit' }), [])
  const actions = useMemo(
    () => ({ edit, commit, undo: () => dispatch({ type: 'undo' }), redo: () => dispatch({ type: 'redo' }) }),
    [edit, commit],
  )

  async function loadTheirs() {
    try {
      adopt(await api.get('/board'))
      unstash()
    } catch (err) {
      setProblem({ text: err.message, stuck: true })
    }
  }

  function keepMine() {
    rev.current = conflict.rev
    inConflict.current = false
    setConflict(null)
    schedule({})
    flush()
  }

  return {
    ready: Boolean(state),
    loadError,
    reload: () => {
      setLoadError('')
      setAttempt((n) => n + 1)
    },
    board: state && {
      doc: state.doc,
      canUndo: state.hist.past.length > 0 || state.doc !== state.hist.doc,
      canRedo: state.hist.future.length > 0 && state.doc === state.hist.doc,
      ...actions,
    },
    status,
    flush,
    conflict,
    problem,
    loadTheirs,
    keepMine,
  }
}

// What went wrong with saving, and what can be done about it. Shown on the page and in the editor.
function Trouble({ conflict, problem, onLoadTheirs, onKeepMine }) {
  if (!conflict && !problem) return null
  return (
    <div role="alert" className="rise-in flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-ember/40 bg-[color-mix(in_oklab,var(--color-ember)_14%,var(--color-surface))] px-4 py-3 text-sm">
      <CircleAlert size={18} className="shrink-0 text-ember" />
      {conflict ? (
        <>
          <p className="min-w-0 flex-1 basis-72">
            This board was changed in another tab or window, so the changes made here are not saved. Loading the newer board drops them; keeping yours
            replaces the other copy.
          </p>
          <button type="button" onClick={onLoadTheirs} className="btn btn-secondary">
            Load the newer board
          </button>
          <button type="button" onClick={onKeepMine} className="btn btn-primary">
            Keep mine
          </button>
        </>
      ) : (
        <>
          <p className="min-w-0 flex-1 basis-72">Not saved: {problem.text} Your changes are kept on this computer and saving is tried again.</p>
          {problem.stuck && (
            <button type="button" onClick={onLoadTheirs} className="btn btn-secondary">
              Go back to the saved board
            </button>
          )}
        </>
      )}
    </div>
  )
}

// The small view: everything on the board, fitted to the box, and nothing in it can be touched.
// `still` holds the picture as it is while the editor is open over it.
function Preview({ doc: latest, still }) {
  const [doc, setDoc] = useState(latest)
  if (!still && doc !== latest) setDoc(latest)
  const [size, setSize] = useState(null)
  const frame = useRef(null)

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setSize({ w: entry.contentRect.width, h: entry.contentRect.height }))
    observer.observe(frame.current)
    return () => observer.disconnect()
  }, [])

  const nodes = useMemo(() => doc.elements.map((el, index) => toNode(el, index)), [doc.elements])
  const edges = useMemo(() => doc.connectors.map((c) => toEdge(c)), [doc.connectors])
  const viewport = useMemo(() => size && viewFor(doc.elements, size.w, size.h, PREVIEW_MARGIN), [doc.elements, size])

  return (
    <div ref={frame} inert className="board-preview absolute inset-0">
      {viewport && (
        <ReactFlow
          id="board-preview"
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          viewport={viewport}
          connectionMode={ConnectionMode.Loose}
          minZoom={0.001}
          nodesDraggable={false}
          nodesConnectable={false}
          nodesFocusable={false}
          edgesFocusable={false}
          elementsSelectable={false}
          panOnDrag={false}
          zoomOnScroll={false}
          zoomOnPinch={false}
          zoomOnDoubleClick={false}
          preventScrolling={false}
          defaultMarkerColor={null}
          zIndexMode="manual"
        />
      )}
    </div>
  )
}

export default function Board() {
  const { user } = useAuth()
  const data = useBoard(user?.id)
  const { board, status, conflict, problem } = data
  const [params, setParams] = useSearchParams()
  const location = useLocation()
  const navigate = useNavigate()
  const hintId = useId()
  const box = useRef(null)
  const opener = useRef(null)
  const screen = useRef(null)
  const leaving = useRef(false)

  const open = params.get('board') === 'open' && data.ready
  // Closing takes a moment (the board shrinks back into its box), however it was asked for: the button, Esc or Back.
  const [wasOpen, setWasOpen] = useState(open)
  const [closing, setClosing] = useState(false)
  if (open !== wasOpen) {
    setWasOpen(open)
    setClosing(!open)
  }
  const phase = open ? 'open' : closing ? 'closing' : 'closed'
  useEffect(() => {
    leaving.current = false
  }, [open])
  useEffect(() => {
    if (!closing) return
    const timer = setTimeout(() => {
      setClosing(false)
      opener.current?.focus()
    }, 260)
    return () => clearTimeout(timer)
  }, [closing])

  // Where the box is on screen, for the board to grow out of and shrink back into (board.css).
  // This runs before the page behind is frozen and after it is released, so the scrollbar is there both times.
  useLayoutEffect(() => {
    if (phase === 'closed' || !box.current || !screen.current) return
    const r = box.current.getBoundingClientRect()
    const edge = (n, max) => `${Math.min(Math.max(n, 0), max)}px`
    const style = screen.current.style
    style.setProperty('--box-t', edge(r.top, innerHeight))
    style.setProperty('--box-l', edge(r.left, innerWidth))
    style.setProperty('--box-r', edge(innerWidth - r.right, innerWidth))
    style.setProperty('--box-b', edge(innerHeight - r.bottom, innerHeight))
  }, [phase])

  // While the board fills the screen, the page behind it neither scrolls nor takes focus.
  useLayoutEffect(() => {
    if (phase !== 'open') return
    const page = document.getElementById('root')
    page.inert = true
    document.documentElement.style.overflow = 'hidden'
    return () => {
      page.inert = false
      document.documentElement.style.overflow = ''
    }
  }, [phase])

  function openBoard() {
    setParams({ board: 'open' }, { state: { fromBox: true } })
  }

  function closeBoard() {
    if (leaving.current) return
    leaving.current = true
    data.flush()
    // Opened from the box: step back, so Back and the close button end in the same place.
    if (location.state?.fromBox) navigate(-1)
    else setParams({}, { replace: true })
  }

  if (!data.ready) {
    if (data.loadError) return <ErrorMessage message={data.loadError} onRetry={data.reload} />
    return (
      <div role="status" aria-label="Loading the board" className={BOX}>
        <div className="board-skeleton absolute inset-0" />
      </div>
    )
  }

  const count = board.doc.elements.length
  const trouble = <Trouble conflict={conflict} problem={problem} onLoadTheirs={data.loadTheirs} onKeepMine={data.keepMine} />

  return (
    <section aria-label="Board" className="space-y-2">
      {phase !== 'open' && trouble}
      <div ref={box} className={BOX}>
        {count > 0 && <Preview doc={board.doc} still={phase === 'open'} />}
        <button
          ref={opener}
          type="button"
          onClick={openBoard}
          aria-label={count ? `Open board (${count} ${count === 1 ? 'element' : 'elements'})` : 'Open board'}
          aria-describedby={count ? undefined : hintId}
          className="board-open"
        >
          {count ? (
            <span className="board-hint absolute right-3 bottom-3">
              <Maximize2 size={14} /> Open board
            </span>
          ) : (
            <span className="m-auto flex flex-col items-center gap-3 px-6 text-center">
              <span className="flex size-12 items-center justify-center rounded-full bg-accent-soft text-accent">
                <Shapes size={22} />
              </span>
              <span className="font-serif text-lg font-semibold">Your board is empty</span>
              <span id={hintId} className="max-w-sm text-sm text-muted">
                Sticky notes, shapes, frames and pictures, laid out any way you like.
              </span>
              <span className="board-hint">
                <Maximize2 size={14} /> Open board
              </span>
            </span>
          )}
        </button>
      </div>
      {status !== 'saved' && !conflict && phase !== 'open' && <SaveStatus status={status} />}

      {phase !== 'closed' &&
        createPortal(
          <div ref={screen} role="dialog" aria-modal="true" aria-label="Board" data-closing={phase === 'closing' ? '' : undefined} className="board board-screen">
            <BoardEditor
              board={board}
              status={conflict ? null : status}
              trouble={trouble}
              viewKey={`board_view:${user?.id}`}
              motion={!reducedMotion()}
              onClose={closeBoard}
            />
          </div>,
          document.body,
        )}
    </section>
  )
}
