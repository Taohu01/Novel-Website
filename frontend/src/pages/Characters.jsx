import { Plus, Search, Users } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useOutletContext } from 'react-router-dom'
import { Avatar, EmptyState, ErrorMessage, Loading } from '../components/ui'
import { CHARACTER_ROLES } from '../config'
import { useToast } from '../context/ToastContext'
import { api } from '../lib/api'
import { useApi } from '../lib/useApi'

const roleLabel = Object.fromEntries(CHARACTER_ROLES.map((r) => [r.value, r.label]))

export default function Characters() {
  const { novel } = useOutletContext()
  const characters = useApi(`/novels/${novel.id}/characters`)
  const navigate = useNavigate()
  const toast = useToast()
  const [name, setName] = useState('')
  const [query, setQuery] = useState('')
  const [role, setRole] = useState('')
  const [busy, setBusy] = useState(false)

  if (characters.loading && !characters.data) return <Loading />
  if (characters.error && !characters.data) return <ErrorMessage message={characters.error} onRetry={characters.reload} />

  async function create(e) {
    e.preventDefault()
    setBusy(true)
    try {
      const created = await api.post(`/novels/${novel.id}/characters`, { name })
      navigate(`/novels/${novel.id}/characters/${created.id}`)
    } catch (err) {
      toast(err.message, { tone: 'error' })
      setBusy(false)
    }
  }

  const q = query.trim().toLowerCase()
  const list = characters.data.filter((c) => (!role || c.role === role) && (!q || `${c.name} ${c.summary}`.toLowerCase().includes(q)))

  return (
    <div>
      <form onSubmit={create} className="mb-5 flex gap-2">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={120}
          placeholder="New character's name"
          aria-label="New character's name"
          className="input max-w-xs"
        />
        <button disabled={busy || !name.trim()} className="btn btn-primary">
          <Plus size={16} /> Add
        </button>
      </form>

      {characters.data.length === 0 ? (
        <EmptyState icon={Users} title="No characters yet">
          Add someone above. Each character gets a profile with fields you can rename, add or remove.
        </EmptyState>
      ) : (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <label className="relative min-w-0 flex-1 sm:max-w-xs">
              <Search size={16} className="absolute top-1/2 left-3 -translate-y-1/2 text-faint" />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search characters" className="input pl-9" />
            </label>
            <div role="group" aria-label="Filter by role" className="flex flex-wrap gap-1">
              {[{ value: '', label: 'All' }, ...CHARACTER_ROLES].map((r) => (
                <button
                  key={r.value}
                  onClick={() => setRole(r.value)}
                  aria-pressed={role === r.value}
                  className={`rounded-full px-3 py-1 text-sm ${role === r.value ? 'bg-accent text-white' : 'bg-ink/5 text-muted hover:text-ink'}`}
                >
                  {r.label}
                </button>
              ))}
            </div>
          </div>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {list.map((c) => (
              <li key={c.id}>
                <Link to={c.id} className="card flex h-full gap-3 p-4 transition-colors hover:border-accent/40">
                  <Avatar name={c.name} imageUrl={c.imageUrl} size={48} />
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{c.name}</p>
                    <p className="text-xs text-muted">{roleLabel[c.role]}</p>
                    {c.summary && <p className="mt-1 line-clamp-2 text-sm text-muted">{c.summary}</p>}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
          {list.length === 0 && <p className="py-10 text-center text-sm text-muted">No characters match.</p>}
        </>
      )}
    </div>
  )
}
