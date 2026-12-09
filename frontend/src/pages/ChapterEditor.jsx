import { ArrowLeft, History, Maximize2, Minimize2, PanelLeft, Plus, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, useNavigate, useParams } from 'react-router-dom'
import RichEditor from '../components/RichEditor'
import SaveStatus from '../components/SaveStatus'
import { ErrorMessage, Loading } from '../components/ui'
import { CHAPTER_STATUSES } from '../config'
import { useToast } from '../context/ToastContext'
import { api } from '../lib/api'
import { formatDateTime, formatWords, timeAgo } from '../lib/format'
import { useApi } from '../lib/useApi'
import { useAutosave } from '../lib/useAutosave'
import { countWords } from '../lib/words'

// Remount per chapter so pending changes are saved and state starts fresh.
export default function ChapterEditorRoute() {
  const { chapterId } = useParams()
  return <ChapterEditor key={chapterId} />
}

function ChapterEditor() {
  const { novelId, chapterId } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const novel = useApi(`/novels/${novelId}`)
  const chapters = useApi(`/novels/${novelId}/chapters`)
  const chapter = useApi(`/chapters/${chapterId}`)

  const [title, setTitle] = useState(null)
  const [status, setStatus] = useState(null)
  const [words, setWords] = useState(null)
  const [editorKey, setEditorKey] = useState(0)
  const [focus, setFocus] = useState(false)
  const [showChapters, setShowChapters] = useState(() => window.innerWidth >= 1024)
  const [showVersions, setShowVersions] = useState(false)
  const countTimer = useRef(null)

  const autosave = useAutosave(async (patch) => {
    const updated = await api.patch(`/chapters/${chapterId}`, patch)
    chapters.setData((list) => list?.map((c) => (c.id === updated.id ? updated : c)))
  })

  useEffect(() => {
    function onKey(e) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault()
        autosave.flush()
      }
      if (e.key === 'Escape') setFocus(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [autosave])

  useEffect(() => () => clearTimeout(countTimer.current), [])

  if (chapter.loading && !chapter.data) return <Loading />
  if (chapter.error && !chapter.data)
    return (
      <div className="mx-auto max-w-md px-4 py-16">
        <ErrorMessage message={chapter.error} onRetry={chapter.reload} />
        <Link to={`/novels/${novelId}`} className="btn btn-ghost mt-4 w-full">
          Back to the novel
        </Link>
      </div>
    )

  const c = chapter.data
  const currentTitle = title ?? c.title
  const currentStatus = status ?? c.status
  const wordCount = words ?? c.wordCount

  function onContent(html, editor) {
    autosave.schedule({ content: html })
    clearTimeout(countTimer.current)
    countTimer.current = setTimeout(() => setWords(countWords(editor.getText())), 300)
  }

  function onTitle(value) {
    setTitle(value)
    if (value.trim()) autosave.schedule({ title: value })
  }

  async function newChapter() {
    try {
      await autosave.flush()
      const created = await api.post(`/novels/${novelId}/chapters`)
      navigate(`/novels/${novelId}/chapters/${created.id}`)
    } catch (err) {
      toast(err.message, { tone: 'error' })
    }
  }

  async function restore(versionId) {
    await autosave.flush()
    const restored = await api.post(`/chapters/${chapterId}/versions/${versionId}/restore`)
    chapter.setData(restored)
    setWords(restored.wordCount)
    setEditorKey((k) => k + 1)
    setShowVersions(false)
    toast('Version restored. The previous text was kept in the history.')
  }

  return (
    <div className="flex h-dvh flex-col">
      {!focus && (
        <header className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b border-line bg-paper px-3 py-2 sm:px-4">
          <Link to={`/novels/${novelId}`} className="btn-icon" aria-label="Back to chapters" title="Back to chapters">
            <ArrowLeft size={18} />
          </Link>
          <button
            onClick={() => setShowChapters((v) => !v)}
            className={`btn-icon ${showChapters ? 'bg-ink/5 text-ink' : ''}`}
            aria-label="Show chapter list"
            aria-pressed={showChapters}
            title="Chapters"
          >
            <PanelLeft size={18} />
          </button>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs text-muted">{novel.data?.title ?? ' '}</p>
            <input
              value={currentTitle}
              onChange={(e) => onTitle(e.target.value)}
              maxLength={200}
              aria-label="Chapter title"
              className="w-full truncate bg-transparent font-serif text-lg font-semibold outline-none"
            />
          </div>
          <select
            value={currentStatus}
            onChange={(e) => {
              setStatus(e.target.value)
              autosave.schedule({ status: e.target.value })
            }}
            aria-label="Chapter status"
            className="input w-auto py-1.5"
          >
            {CHAPTER_STATUSES.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
          <span className="text-sm text-muted tabular-nums">{formatWords(wordCount)}</span>
          <SaveStatus status={autosave.status} />
          <div className="flex">
            <button
              onClick={() => setShowVersions((v) => !v)}
              className={`btn-icon ${showVersions ? 'bg-ink/5 text-ink' : ''}`}
              aria-label="Version history"
              title="Version history"
            >
              <History size={18} />
            </button>
            <button onClick={() => setFocus(true)} className="btn-icon" aria-label="Focus mode" title="Focus mode (Esc to leave)">
              <Maximize2 size={18} />
            </button>
          </div>
        </header>
      )}

      <div className="relative flex min-h-0 flex-1">
        {showChapters && !focus && (
          <aside className="absolute inset-y-0 left-0 z-20 flex w-72 flex-col border-r border-line bg-paper shadow-lg lg:static lg:shadow-none">
            <div className="flex items-center justify-between px-4 pt-3 pb-2">
              <span className="label">Chapters</span>
              <button onClick={() => setShowChapters(false)} className="btn-icon size-7 lg:hidden" aria-label="Close chapter list">
                <X size={16} />
              </button>
            </div>
            <ol className="flex-1 overflow-y-auto px-2">
              {chapters.data?.map((item, i) => (
                <li key={item.id}>
                  <NavLink
                    to={`/novels/${novelId}/chapters/${item.id}`}
                    onClick={() => window.innerWidth < 1024 && setShowChapters(false)}
                    className={({ isActive }) =>
                      `flex gap-2 rounded-lg px-2 py-2 text-sm ${isActive ? 'bg-accent-soft text-accent' : 'hover:bg-ink/5'}`
                    }
                  >
                    <span className="w-5 shrink-0 text-right text-faint tabular-nums">{i + 1}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{item.id === chapterId ? currentTitle || 'Untitled' : item.title}</span>
                      <span className="text-xs text-faint">{formatWords(item.id === chapterId ? wordCount : item.wordCount)}</span>
                    </span>
                  </NavLink>
                </li>
              ))}
            </ol>
            <div className="border-t border-line p-2">
              <button onClick={newChapter} className="btn btn-ghost w-full justify-start">
                <Plus size={16} /> New chapter
              </button>
            </div>
          </aside>
        )}

        <main className="min-w-0 flex-1 overflow-y-auto">
          <div className="mx-auto max-w-[720px] px-5 pb-32 sm:px-8">
            <RichEditor
              key={editorKey}
              initialContent={c.content}
              onChange={onContent}
              placeholder="Begin the chapter…"
              autofocus
              toolbar={!focus}
              toolbarClassName="sticky top-0 z-10 -mx-2 mb-6 border-b border-line bg-paper/95 px-1 py-1.5 backdrop-blur"
            />
            {focus && <div className="h-8" />}
          </div>
        </main>

        {showVersions && !focus && (
          <VersionsPanel chapterId={chapterId} flush={autosave.flush} onRestore={restore} onClose={() => setShowVersions(false)} />
        )}
      </div>

      {focus && (
        <div className="fixed right-4 bottom-4 flex items-center gap-3 rounded-full border border-line bg-surface/90 px-3 py-1.5 shadow-sm backdrop-blur">
          <span className="text-xs text-muted tabular-nums">{formatWords(wordCount)}</span>
          <SaveStatus status={autosave.status} />
          <button onClick={() => setFocus(false)} className="btn-icon size-7" aria-label="Leave focus mode" title="Leave focus mode (Esc)">
            <Minimize2 size={16} />
          </button>
        </div>
      )}
    </div>
  )
}

function VersionsPanel({ chapterId, flush, onRestore, onClose }) {
  const versions = useApi(`/chapters/${chapterId}/versions`)
  const toast = useToast()
  const [preview, setPreview] = useState(null)
  const [busy, setBusy] = useState(false)

  async function run(action) {
    setBusy(true)
    try {
      await action()
    } catch (err) {
      toast(err.message, { tone: 'error' })
    } finally {
      setBusy(false)
    }
  }

  const saveVersion = () =>
    run(async () => {
      await flush()
      await api.post(`/chapters/${chapterId}/versions`, { label: 'Saved by you' })
      await versions.reload()
      toast('Version saved')
    })

  return (
    <aside className="absolute inset-y-0 right-0 z-20 flex w-full max-w-sm flex-col border-l border-line bg-surface shadow-lg lg:static lg:shadow-none">
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <h2 className="font-semibold">{preview ? 'Preview' : 'Version history'}</h2>
        <button onClick={preview ? () => setPreview(null) : onClose} className="btn-icon size-8" aria-label={preview ? 'Back to versions' : 'Close'}>
          {preview ? <ArrowLeft size={16} /> : <X size={16} />}
        </button>
      </div>

      {preview ? (
        <>
          <div className="border-b border-line px-4 py-3 text-sm">
            <p className="font-medium">{preview.label}</p>
            <p className="text-muted">
              {formatDateTime(preview.createdAt)} · {formatWords(preview.wordCount)}
            </p>
            <button onClick={() => run(() => onRestore(preview.id))} disabled={busy} className="btn btn-primary mt-3 w-full">
              Restore this version
            </button>
          </div>
          <div className="flex-1 overflow-y-auto px-4 py-4 text-sm">
            <RichEditor key={preview.id} initialContent={preview.content} editable={false} toolbar={false} />
          </div>
        </>
      ) : (
        <>
          <div className="border-b border-line p-4">
            <button onClick={saveVersion} disabled={busy} className="btn btn-secondary w-full">
              Save a version now
            </button>
            <p className="mt-2 text-xs text-muted">A version is also kept automatically every 10 minutes while you write. The last 50 are kept.</p>
          </div>
          <ul className="flex-1 overflow-y-auto">
            {versions.loading && !versions.data && <Loading />}
            {versions.data?.length === 0 && <li className="p-4 text-sm text-muted">No versions yet. Start writing and one will appear.</li>}
            {versions.data?.map((v) => (
              <li key={v.id}>
                <button
                  onClick={() => run(async () => setPreview(await api.get(`/chapters/${chapterId}/versions/${v.id}`)))}
                  className="w-full border-b border-line px-4 py-3 text-left text-sm hover:bg-paper"
                >
                  <span className="block font-medium">{v.label}</span>
                  <span className="text-muted">
                    {timeAgo(v.createdAt)} · {formatWords(v.wordCount)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </aside>
  )
}
