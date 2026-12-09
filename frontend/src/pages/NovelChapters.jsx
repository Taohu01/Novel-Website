import { ArrowDown, ArrowUp, BookOpen, Plus, Search, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useOutletContext } from 'react-router-dom'
import { EmptyState, ErrorMessage, Loading } from '../components/ui'
import { CHAPTER_STATUSES } from '../config'
import { useToast } from '../context/ToastContext'
import { api } from '../lib/api'
import { formatWords, timeAgo } from '../lib/format'
import { useApi } from '../lib/useApi'

export default function NovelChapters() {
  const { novel, reloadNovel } = useOutletContext()
  const chapters = useApi(`/novels/${novel.id}/chapters`)
  const navigate = useNavigate()
  const toast = useToast()
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('')
  const [creating, setCreating] = useState(false)

  if (chapters.loading && !chapters.data) return <Loading />
  if (chapters.error && !chapters.data) return <ErrorMessage message={chapters.error} onRetry={chapters.reload} />

  const all = chapters.data
  const q = query.trim().toLowerCase()
  const filtered = all.filter((c) => (!status || c.status === status) && (!q || `${c.title} ${c.excerpt}`.toLowerCase().includes(q)))
  const canReorder = !q && !status

  async function create() {
    setCreating(true)
    try {
      const chapter = await api.post(`/novels/${novel.id}/chapters`)
      navigate(`/novels/${novel.id}/chapters/${chapter.id}`)
    } catch (err) {
      toast(err.message, { tone: 'error' })
      setCreating(false)
    }
  }

  async function move(index, direction) {
    const next = [...all]
    const [item] = next.splice(index, 1)
    next.splice(index + direction, 0, item)
    chapters.setData(next)
    try {
      await api.post(`/novels/${novel.id}/chapters/reorder`, { ids: next.map((c) => c.id) })
    } catch (err) {
      toast(err.message, { tone: 'error' })
      chapters.reload()
    }
  }

  async function changeStatus(chapter, value) {
    chapters.setData((list) => list.map((c) => (c.id === chapter.id ? { ...c, status: value } : c)))
    try {
      await api.patch(`/chapters/${chapter.id}`, { status: value })
    } catch (err) {
      toast(err.message, { tone: 'error' })
      chapters.reload()
    }
  }

  async function remove(chapter) {
    try {
      await api.delete(`/chapters/${chapter.id}`)
      chapters.setData((list) => list.filter((c) => c.id !== chapter.id))
      reloadNovel()
      toast(`“${chapter.title}” moved to the Trash`, {
        action: {
          label: 'Undo',
          onClick: async () => {
            await api.post(`/trash/chapter/${chapter.id}/restore`)
            chapters.reload()
            reloadNovel()
          },
        },
      })
    } catch (err) {
      toast(err.message, { tone: 'error' })
    }
  }

  if (all.length === 0)
    return (
      <EmptyState
        icon={BookOpen}
        title="No chapters yet"
        action={
          <button onClick={create} disabled={creating} className="btn btn-primary">
            <Plus size={16} /> Write the first chapter
          </button>
        }
      >
        Chapters are saved automatically while you write.
      </EmptyState>
    )

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <label className="relative min-w-0 flex-1 sm:max-w-xs">
          <Search size={16} className="absolute top-1/2 left-3 -translate-y-1/2 text-faint" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search chapters" className="input pl-9" />
        </label>
        <select value={status} onChange={(e) => setStatus(e.target.value)} className="input w-auto" aria-label="Filter by status">
          <option value="">All statuses</option>
          {CHAPTER_STATUSES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
        <button onClick={create} disabled={creating} className="btn btn-primary ml-auto">
          <Plus size={16} /> New chapter
        </button>
      </div>

      {filtered.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted">No chapters match.</p>
      ) : (
        <ol className="card divide-y divide-line">
          {filtered.map((c) => {
            const index = all.indexOf(c)
            return (
              <li key={c.id} className="flex items-start gap-3 p-3 sm:p-4">
                <span className="mt-0.5 w-6 shrink-0 text-right font-serif text-sm text-faint tabular-nums">{index + 1}</span>
                <div className="min-w-0 flex-1">
                  <Link to={`/novels/${novel.id}/chapters/${c.id}`} className="font-serif text-lg font-semibold hover:text-accent">
                    {c.title}
                  </Link>
                  <p className="mt-0.5 line-clamp-2 text-sm text-muted">{c.excerpt || 'Empty chapter'}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-faint">
                    <select
                      value={c.status}
                      onChange={(e) => changeStatus(c, e.target.value)}
                      aria-label={`Status of ${c.title}`}
                      className="rounded-md border border-line bg-paper px-1.5 py-0.5 text-xs text-ink"
                    >
                      {CHAPTER_STATUSES.map((s) => (
                        <option key={s.value} value={s.value}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                    <span>{formatWords(c.wordCount)}</span>
                    <span>Edited {timeAgo(c.updatedAt)}</span>
                  </div>
                </div>
                <div className="flex shrink-0 flex-col sm:flex-row">
                  {canReorder && (
                    <>
                      <button onClick={() => move(index, -1)} disabled={index === 0} className="btn-icon" aria-label={`Move ${c.title} up`}>
                        <ArrowUp size={16} />
                      </button>
                      <button onClick={() => move(index, 1)} disabled={index === all.length - 1} className="btn-icon" aria-label={`Move ${c.title} down`}>
                        <ArrowDown size={16} />
                      </button>
                    </>
                  )}
                  <button onClick={() => remove(c)} className="btn-icon hover:text-danger" aria-label={`Delete ${c.title}`}>
                    <Trash2 size={16} />
                  </button>
                </div>
              </li>
            )
          })}
        </ol>
      )}
    </div>
  )
}
