import { BookOpen, FileText, RotateCcw, StickyNote, Trash2, User } from 'lucide-react'
import { useState } from 'react'
import { EmptyState, ErrorMessage, Loading, PageHeader } from '../components/ui'
import { useToast } from '../context/ToastContext'
import { api } from '../lib/api'
import { timeAgo } from '../lib/format'
import { useApi } from '../lib/useApi'

const TYPES = {
  novel: { label: 'Novel', icon: BookOpen },
  chapter: { label: 'Chapter', icon: FileText },
  character: { label: 'Character', icon: User },
  note: { label: 'Note', icon: StickyNote },
}

export default function Trash() {
  const trash = useApi('/trash')
  const toast = useToast()
  const [busy, setBusy] = useState(false)

  if (trash.loading && !trash.data) return <Loading />
  if (trash.error && !trash.data) return <ErrorMessage message={trash.error} onRetry={trash.reload} />

  const { items, retentionDays } = trash.data

  async function run(action, message) {
    setBusy(true)
    try {
      await action()
      await trash.reload()
      if (message) toast(message)
    } catch (err) {
      toast(err.message, { tone: 'error' })
    } finally {
      setBusy(false)
    }
  }

  const restore = (item) => run(() => api.post(`/trash/${item.type}/${item.id}/restore`), `Restored “${item.title}”`)

  const purge = (item) => {
    if (!window.confirm(`Delete “${item.title}” forever? This cannot be undone.`)) return
    run(() => api.delete(`/trash/${item.type}/${item.id}`))
  }

  const emptyTrash = () => {
    if (!window.confirm(`Delete all ${items.length} items forever? This cannot be undone.`)) return
    run(() => api.delete('/trash'), 'Trash emptied')
  }

  return (
    <div>
      <PageHeader
        title="Trash"
        description={`Deleted items stay here for ${retentionDays} days, then they are removed for good.`}
        actions={
          items.length > 0 && (
            <button onClick={emptyTrash} disabled={busy} className="btn btn-danger border border-danger/30">
              <Trash2 size={16} /> Empty trash
            </button>
          )
        }
      />
      {items.length === 0 ? (
        <EmptyState icon={Trash2} title="The Trash is empty">
          Anything you delete lands here first, so it can be brought back.
        </EmptyState>
      ) : (
        <ul className="card divide-y divide-line">
          {items.map((item) => {
            const { label, icon: Icon } = TYPES[item.type]
            return (
              <li key={`${item.type}-${item.id}`} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <Icon size={18} className="shrink-0 text-muted" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{item.title || 'Untitled'}</p>
                  <p className="text-xs text-muted">
                    {label}
                    {item.novelTitle && ` in ${item.novelTitle}`} · deleted {timeAgo(item.deletedAt)}
                  </p>
                </div>
                <div className="flex gap-1">
                  <button onClick={() => restore(item)} disabled={busy} className="btn btn-secondary">
                    <RotateCcw size={16} /> Restore
                  </button>
                  <button onClick={() => purge(item)} disabled={busy} className="btn btn-danger">
                    Delete forever
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
