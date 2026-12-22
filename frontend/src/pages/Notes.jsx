import { ArrowLeft, LayoutDashboard, List, Pin, PinOff, Plus, Search, StickyNote, Trash2 } from 'lucide-react'
import { lazy, Suspense, useMemo, useState } from 'react'
import { useOutletContext, useSearchParams } from 'react-router-dom'
import DiaryAndMoney from '../components/DiaryAndMoney'
import RichEditor from '../components/RichEditor'
import SaveStatus from '../components/SaveStatus'
import { EmptyState, ErrorMessage, Loading, PageHeader } from '../components/ui'
import { useToast } from '../context/ToastContext'
import { api } from '../lib/api'
import { timeAgo } from '../lib/format'
import { useApi } from '../lib/useApi'
import { useAutosave } from '../lib/useAutosave'
import { htmlToText } from '../lib/words'

// The board pulls in the graph library; load it only here.
const Board = lazy(() => import('../components/board/Board'))

const VIEWS = [
  { value: 'board', label: 'Board', icon: LayoutDashboard },
  { value: 'list', label: 'List', icon: List },
]

// /notes: the board, or the list of every note (including those that belong to a novel), then the diary and the money tables.
// A link to one note (?note=<id>) always opens the list.
export function GlobalNotes() {
  const [params, setParams] = useSearchParams()
  const [chosen, setChosen] = useState('board')
  const view = params.get('note') ? 'list' : chosen

  function show(next) {
    setChosen(next)
    if (params.get('note')) setParams({}, { replace: true })
  }

  return (
    <>
      <PageHeader
        title="Notes"
        description="Ideas, research and anything else. Link a note to a novel to see it there too."
        actions={
          <div role="group" aria-label="View" className="flex rounded-lg border border-line bg-surface p-0.5">
            {VIEWS.map(({ value, label, icon: Icon }) => (
              <button
                key={value}
                type="button"
                onClick={() => show(value)}
                aria-pressed={view === value}
                className={`flex min-h-10 items-center gap-1.5 rounded-md px-3 text-sm font-medium transition-colors sm:min-h-8 ${
                  view === value ? 'bg-accent-soft text-accent' : 'text-muted hover:text-ink'
                }`}
              >
                <Icon size={15} /> {label}
              </button>
            ))}
          </div>
        }
      />
      {view === 'board' ? (
        <Suspense fallback={<Loading />}>
          <Board />
        </Suspense>
      ) : (
        <NotesWorkspace />
      )}
      <div className="mt-12">
        <DiaryAndMoney />
      </div>
    </>
  )
}

// /novels/:id/notes
export function NovelNotes() {
  const { novel } = useOutletContext()
  return <NotesWorkspace novelId={novel.id} />
}

function NotesWorkspace({ novelId }) {
  const notes = useApi(novelId ? `/notes?novelId=${novelId}` : '/notes')
  const novels = useApi(novelId ? null : '/novels')
  const [params, setParams] = useSearchParams()
  const [query, setQuery] = useState('')
  const toast = useToast()
  const selectedId = params.get('note')
  const select = (id) => setParams(id ? { note: id } : {}, { replace: !id })

  const plain = useMemo(() => new Map(notes.data?.map((n) => [n.id, htmlToText(n.content)])), [notes.data])

  if (notes.loading && !notes.data) return <Loading />
  if (notes.error && !notes.data) return <ErrorMessage message={notes.error} onRetry={notes.reload} />

  const novelTitles = new Map(novels.data?.map((n) => [n.id, n.title]))
  const q = query.trim().toLowerCase()
  const list = notes.data.filter((n) => !q || `${n.title} ${plain.get(n.id)}`.toLowerCase().includes(q))
  const selected = notes.data.find((n) => n.id === selectedId)

  async function create() {
    try {
      const note = await api.post('/notes', { novelId: novelId ?? null })
      notes.setData((list) => [note, ...list])
      select(note.id)
    } catch (err) {
      toast(err.message, { tone: 'error' })
    }
  }

  function changed(updated) {
    notes.setData((list) => {
      const next = list.map((n) => (n.id === updated.id ? { ...n, ...updated } : n))
      // A note moved to another novel leaves this novel's list.
      return novelId ? next.filter((n) => n.novelId === novelId) : next
    })
  }

  async function remove(note) {
    try {
      await api.delete(`/notes/${note.id}`)
      notes.setData((list) => list.filter((n) => n.id !== note.id))
      select(null)
      toast('Note moved to the Trash', {
        action: { label: 'Undo', onClick: () => api.post(`/trash/note/${note.id}/restore`).then(notes.reload) },
      })
    } catch (err) {
      toast(err.message, { tone: 'error' })
    }
  }

  if (notes.data.length === 0)
    return (
      <EmptyState
        icon={StickyNote}
        title="No notes yet"
        action={
          <button onClick={create} className="btn btn-primary">
            <Plus size={16} /> New note
          </button>
        }
      >
        Keep research, plot ideas and world details here.
      </EmptyState>
    )

  return (
    <div className="grid gap-4 md:grid-cols-[280px_1fr] lg:grid-cols-[320px_1fr]">
      <div className={`${selected ? 'hidden md:block' : ''}`}>
        <div className="mb-3 flex gap-2">
          <label className="relative min-w-0 flex-1">
            <Search size={16} className="absolute top-1/2 left-3 -translate-y-1/2 text-faint" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search notes" className="input pl-9" />
          </label>
          <button onClick={create} className="btn btn-primary" aria-label="New note" title="New note">
            <Plus size={16} />
          </button>
        </div>
        <ul className="card max-h-[70vh] divide-y divide-line overflow-y-auto">
          {list.map((n) => (
            <li key={n.id}>
              <button
                onClick={() => select(n.id)}
                aria-current={n.id === selectedId}
                className={`block w-full px-4 py-3 text-left ${n.id === selectedId ? 'bg-accent-soft' : 'hover:bg-paper'}`}
              >
                <span className="flex items-center gap-1.5">
                  {n.pinned && <Pin size={12} className="shrink-0 text-accent" aria-label="Pinned" />}
                  <span className="truncate text-sm font-semibold">{n.title || 'Untitled note'}</span>
                </span>
                <span className="mt-0.5 line-clamp-2 text-xs text-muted">{plain.get(n.id) || 'Empty'}</span>
                <span className="mt-1 block text-xs text-faint">
                  {!novelId && n.novelId && `${novelTitles.get(n.novelId) ?? 'Novel'} · `}
                  {timeAgo(n.updatedAt)}
                </span>
              </button>
            </li>
          ))}
          {list.length === 0 && <li className="px-4 py-6 text-center text-sm text-muted">No notes match.</li>}
        </ul>
      </div>

      {selected ? (
        <NoteEditor
          key={selected.id}
          note={selected}
          novels={novelId ? null : novels.data}
          onChange={changed}
          onDelete={() => remove(selected)}
          onBack={() => select(null)}
        />
      ) : (
        <div className="card hidden items-center justify-center p-10 text-sm text-muted md:flex">Pick a note, or create a new one.</div>
      )}
    </div>
  )
}

function NoteEditor({ note, novels, onChange, onDelete, onBack }) {
  const [title, setTitle] = useState(note.title)
  const autosave = useAutosave(async (patch) => onChange(await api.patch(`/notes/${note.id}`, patch)), 800)

  function update(patch) {
    onChange({ id: note.id, ...patch, updatedAt: new Date().toISOString() })
    autosave.schedule(patch)
  }

  return (
    <section className="card flex min-w-0 flex-col p-4 sm:p-6">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <button onClick={onBack} className="btn-icon md:hidden" aria-label="Back to notes">
          <ArrowLeft size={18} />
        </button>
        {novels && (
          <select
            value={note.novelId ?? ''}
            onChange={(e) => update({ novelId: e.target.value || null })}
            aria-label="Linked novel"
            className="input w-auto max-w-56 py-1.5"
          >
            <option value="">Not linked to a novel</option>
            {novels.map((n) => (
              <option key={n.id} value={n.id}>
                {n.title}
              </option>
            ))}
          </select>
        )}
        <span className="ml-auto">
          <SaveStatus status={autosave.status} />
        </span>
        <button
          onClick={() => update({ pinned: !note.pinned })}
          className={`btn-icon ${note.pinned ? 'text-accent' : ''}`}
          aria-pressed={note.pinned}
          aria-label={note.pinned ? 'Unpin note' : 'Pin note'}
          title={note.pinned ? 'Unpin' : 'Pin to top'}
        >
          <span key={note.pinned ? 'on' : 'off'} className="icon-in">
            {note.pinned ? <PinOff size={18} /> : <Pin size={18} />}
          </span>
        </button>
        <button onClick={onDelete} className="btn-icon hover:text-danger" aria-label="Delete note" title="Move to Trash">
          <Trash2 size={18} />
        </button>
      </div>
      <input
        value={title}
        maxLength={200}
        onChange={(e) => {
          setTitle(e.target.value)
          update({ title: e.target.value })
        }}
        placeholder="Untitled note"
        aria-label="Note title"
        className="mb-3 w-full bg-transparent font-serif text-2xl font-semibold outline-none placeholder:text-faint"
      />
      <RichEditor
        initialContent={note.content}
        onChange={(html) => update({ content: html })}
        variant="note"
        placeholder="Write your note…"
        toolbarClassName="mb-4 border-b border-line pb-2"
      />
    </section>
  )
}
