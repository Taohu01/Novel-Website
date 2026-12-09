import { BookOpen, Plus, Search } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { EmptyState, ErrorMessage, GenreSelect, Loading, PageHeader } from '../components/ui'
import { useToast } from '../context/ToastContext'
import { api } from '../lib/api'
import { colorFor, formatWords, plural, timeAgo } from '../lib/format'
import { useApi } from '../lib/useApi'

export default function Novels() {
  const novels = useApi('/novels')
  const [params, setParams] = useSearchParams()
  const [query, setQuery] = useState('')
  const creating = params.get('new') === '1'
  const setCreating = (on) => setParams(on ? { new: '1' } : {}, { replace: true })

  if (novels.loading && !novels.data) return <Loading />
  if (novels.error && !novels.data) return <ErrorMessage message={novels.error} onRetry={novels.reload} />

  const q = query.trim().toLowerCase()
  const list = novels.data.filter((n) => !q || `${n.title} ${n.genre}`.toLowerCase().includes(q))

  return (
    <div>
      <PageHeader
        title="Novels"
        actions={
          !creating && (
            <button onClick={() => setCreating(true)} className="btn btn-primary">
              <Plus size={16} /> New novel
            </button>
          )
        }
      />

      {creating && <NewNovelForm onCancel={() => setCreating(false)} />}

      {novels.data.length === 0 && !creating ? (
        <EmptyState
          icon={BookOpen}
          title="No novels yet"
          action={
            <button onClick={() => setCreating(true)} className="btn btn-primary">
              <Plus size={16} /> New novel
            </button>
          }
        >
          A novel holds its chapters, characters, relationships and notes.
        </EmptyState>
      ) : (
        <>
          {novels.data.length > 6 && (
            <label className="relative mb-4 block max-w-xs">
              <Search size={16} className="absolute top-1/2 left-3 -translate-y-1/2 text-faint" />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search novels" className="input pl-9" />
            </label>
          )}
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {list.map((n) => (
              <li key={n.id}>
                <NovelCard novel={n} />
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}

function NovelCard({ novel }) {
  return (
    <Link to={`/novels/${novel.id}`} className="card flex h-full gap-4 p-4 transition-colors hover:border-accent/40">
      {novel.coverUrl ? (
        <img src={novel.coverUrl} alt="" className="h-28 w-20 shrink-0 rounded-md object-cover shadow-sm" />
      ) : (
        <span
          aria-hidden="true"
          style={{ background: colorFor(novel.title) }}
          className="flex h-28 w-20 shrink-0 items-end rounded-md p-2 font-serif text-sm leading-tight font-semibold text-white/90 shadow-sm"
        >
          <span className="line-clamp-4">{novel.title}</span>
        </span>
      )}
      <div className="min-w-0 flex-1">
        <h2 className="font-serif text-lg leading-snug font-semibold">{novel.title}</h2>
        {novel.genre && <p className="mt-0.5 text-xs text-muted">{novel.genre}</p>}
        {novel.description && <p className="mt-2 line-clamp-2 text-sm text-muted">{novel.description}</p>}
        <p className="mt-2 text-xs text-faint">
          {plural(novel.chapterCount, 'chapter')} · {formatWords(novel.wordCount)} · {timeAgo(novel.lastActivityAt || novel.updatedAt)}
        </p>
      </div>
    </Link>
  )
}

function NewNovelForm({ onCancel }) {
  const navigate = useNavigate()
  const toast = useToast()
  const [title, setTitle] = useState('')
  const [genre, setGenre] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    try {
      const novel = await api.post('/novels', { title, genre })
      navigate(`/novels/${novel.id}`)
    } catch (err) {
      toast(err.message, { tone: 'error' })
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="card mb-6 grid gap-3 p-4 sm:grid-cols-[2fr_1fr_auto] sm:items-end">
      <label className="block text-sm font-medium">
        Title
        <input autoFocus required maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} className="input mt-1" placeholder="Working title" />
      </label>
      <label className="block text-sm font-medium">
        Genre <span className="font-normal text-faint">(optional)</span>
        <GenreSelect value={genre} onChange={setGenre} />
      </label>
      <div className="flex gap-2">
        <button type="button" onClick={onCancel} className="btn btn-ghost">
          Cancel
        </button>
        <button disabled={busy || !title.trim()} className="btn btn-primary">
          Create
        </button>
      </div>
    </form>
  )
}
