import { ArrowRight, BookOpen, Plus, Search } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { EmptyState, ErrorMessage, Loading, PageHeader } from '../components/ui'
import { GENRES } from '../config'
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

      {creating && <NewNovel onCancel={() => setCreating(false)} />}

      {creating ? null : novels.data.length === 0 ? (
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

// Wallpapers for the genre cards live in public/genres (kept out of git). manifest.json lists, per
// genre, the card shape (width / height of its first picture) and its pictures. Without the folder
// the cards fall back to a colour.
const genreSlug = (genre) => genre.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

const ROTATE_MS = 3 * 60 * 1000 // every card moves on to its next picture every 3 minutes
const STAGGER_MS = 9000 // card by card, so the whole wall does not change at once
const FADE_MS = 1000

let manifestRequest
const loadManifest = () => (manifestRequest ??= fetch('/genres/manifest.json').then((r) => (r.ok ? r.json() : {})).catch(() => ({})))

function useGenreManifest() {
  const [manifest, setManifest] = useState(null)
  useEffect(() => {
    let live = true
    loadManifest().then((data) => live && setManifest(data))
    return () => {
      live = false
    }
  }, [])
  return manifest
}

const stepAt = (phase) => Math.floor((Date.now() - phase) / ROTATE_MS)

// Which picture of a card is on show. `place` is the card's spot on the wall: it starts the card
// on a different picture and shifts the moment it changes.
function useRotation(count, place) {
  const phase = (place * STAGGER_MS) % ROTATE_MS
  const [step, setStep] = useState(() => stepAt(phase))
  useEffect(() => {
    if (count < 2) return undefined
    const timer = setTimeout(() => setStep(stepAt(phase)), (step + 1) * ROTATE_MS + phase - Date.now() + 50)
    return () => clearTimeout(timer)
  }, [step, count, phase])
  return count ? (step + place) % count : 0
}

// A picture that fades into the next one instead of jumping.
function Picture({ src, onError }) {
  const [layers, setLayers] = useState({ prev: null, cur: src })
  const [loaded, setLoaded] = useState(false)
  if (layers.cur !== src) {
    setLayers({ prev: layers.cur, cur: src })
    setLoaded(false)
  }
  useEffect(() => {
    if (!loaded || !layers.prev) return undefined
    const timer = setTimeout(() => setLayers((l) => ({ ...l, prev: null })), FADE_MS + 100)
    return () => clearTimeout(timer)
  }, [loaded, layers.prev])

  return (
    <>
      {layers.prev && <img src={layers.prev} alt="" className="absolute inset-0 size-full object-cover" />}
      <img
        key={layers.cur}
        src={layers.cur}
        alt=""
        loading="lazy"
        onLoad={() => setLoaded(true)}
        onError={onError}
        style={{ transitionDuration: `${FADE_MS}ms` }}
        className={`absolute inset-0 size-full object-cover transition-opacity ${loaded || !layers.prev ? 'opacity-100' : 'opacity-0'}`}
      />
    </>
  )
}

// Heights the colour fallback cards cycle through, so the wall still looks like a Pinterest board.
const FALLBACK_RATIOS = [0.8, 1, 0.75, 1.25, 0.67]

function GenreCard({ genre, index, entry, onPick }) {
  const [failed, setFailed] = useState(false)
  const files = entry?.images
  const active = useRotation(files?.length ?? 0, index)
  const current = files && !failed ? `/genres/${files[active]}` : null
  const ratio = entry ? Math.min(1.8, Math.max(0.62, entry.ratio)) : FALLBACK_RATIOS[index % FALLBACK_RATIOS.length]
  return (
    <button
      type="button"
      onClick={() => onPick(genre, current)}
      className="group relative mb-3 block w-full cursor-pointer overflow-hidden rounded-2xl border border-line bg-surface text-left break-inside-avoid shadow-sm transition-shadow hover:shadow-lg focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:outline-none"
    >
      <div style={{ aspectRatio: ratio, background: colorFor(genre) }} className="relative overflow-hidden">
        {current && (
          <div className="absolute inset-0 transition-transform duration-500 group-hover:scale-105">
            <Picture src={current} onError={() => setFailed(true)} />
          </div>
        )}
      </div>
      <span className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 bg-gradient-to-t from-black/75 via-black/30 to-transparent px-3.5 pt-10 pb-3 text-white">
        <span className="font-serif text-lg leading-tight font-semibold drop-shadow">{genre}</span>
        <ArrowRight size={16} className="mb-1 shrink-0 -translate-x-1 opacity-0 transition group-hover:translate-x-0 group-hover:opacity-100" />
      </span>
    </button>
  )
}

// Two steps: pick a genre from the wall of cards, then name the novel.
function NewNovel({ onCancel }) {
  const navigate = useNavigate()
  const toast = useToast()
  const manifest = useGenreManifest()
  const [pick, setPick] = useState(null) // { genre, image } once a card is chosen
  const [title, setTitle] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    try {
      const novel = await api.post('/novels', { title, genre: pick.genre })
      navigate(`/novels/${novel.id}`)
    } catch (err) {
      toast(err.message, { tone: 'error' })
      setBusy(false)
    }
  }

  if (!pick) {
    return (
      <section className="mb-8">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-serif text-xl font-semibold sm:text-2xl">What kind of story is it?</h2>
            <p className="mt-1 text-sm text-muted">Pick a genre to begin. You can change it later in the novel&rsquo;s settings.</p>
          </div>
          <button type="button" onClick={onCancel} className="btn btn-ghost">
            Cancel
          </button>
        </div>
        {manifest === null ? (
          <Loading />
        ) : (
          <div className="columns-2 gap-3 sm:columns-3 lg:columns-4">
            {GENRES.map((g, i) => (
              <GenreCard key={g} genre={g} index={i} entry={manifest[genreSlug(g)]} onPick={(genre, image) => setPick({ genre, image })} />
            ))}
          </div>
        )}
      </section>
    )
  }

  return (
    <form onSubmit={submit} className="card mb-6 flex flex-col gap-4 p-4 sm:flex-row sm:items-end">
      <div className="flex items-center gap-3 sm:w-56 sm:shrink-0">
        {pick.image && <img src={pick.image} alt="" className="h-16 w-14 rounded-lg object-cover shadow-sm" />}
        <div className="min-w-0">
          <p className="label">Genre</p>
          <p className="truncate font-serif text-lg font-semibold">{pick.genre}</p>
          <button type="button" onClick={() => setPick(null)} className="text-xs font-medium text-accent hover:underline">
            Change genre
          </button>
        </div>
      </div>
      <label className="block flex-1 text-sm font-medium">
        Title
        <input autoFocus required maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} className="input mt-1" placeholder="Working title" />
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
