import { ArrowDown, ArrowLeft, ArrowUp, Network, Plus, Trash2, X } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useOutletContext, useParams } from 'react-router-dom'
import CharacterSheet from '../components/CharacterSheet'
import SaveStatus from '../components/SaveStatus'
import { ErrorMessage, Loading } from '../components/ui'
import { useToast } from '../context/ToastContext'
import { api } from '../lib/api'
import { useApi } from '../lib/useApi'
import { useAutosave } from '../lib/useAutosave'

export default function CharacterProfile() {
  const { characterId } = useParams()
  const character = useApi(`/characters/${characterId}`)

  if (character.loading && !character.data) return <Loading />
  if (character.error && !character.data) return <ErrorMessage message={character.error} onRetry={character.reload} />
  return <CharacterForm key={character.data.id} initial={character.data} />
}

const newFieldId = () => `f-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`

function CharacterForm({ initial }) {
  const { novel } = useOutletContext()
  const navigate = useNavigate()
  const toast = useToast()
  const [c, setC] = useState(initial)
  const autosave = useAutosave((patch) => api.patch(`/characters/${initial.id}`, patch), 800)
  const others = useApi(`/novels/${novel.id}/characters`)
  const relations = useApi(`/novels/${novel.id}/relations`)

  function update(patch, { save = true } = {}) {
    setC((prev) => ({ ...prev, ...patch }))
    if (save) autosave.schedule(patch)
  }

  const setFields = (fields) => update({ fields })
  const editField = (id, patch) => setFields(c.fields.map((f) => (f.id === id ? { ...f, ...patch } : f)))
  const moveField = (index, direction) => {
    const next = [...c.fields]
    const [item] = next.splice(index, 1)
    next.splice(index + direction, 0, item)
    setFields(next)
  }

  async function remove() {
    try {
      await autosave.flush()
      await api.delete(`/characters/${c.id}`)
      navigate(`/novels/${novel.id}/characters`)
      toast(`${c.name} moved to the Trash`, {
        action: {
          label: 'Undo',
          onClick: () => api.post(`/trash/character/${c.id}/restore`).then(() => navigate(`/novels/${novel.id}/characters/${c.id}`)),
        },
      })
    } catch (err) {
      toast(err.message, { tone: 'error' })
    }
  }

  const names = new Map(others.data?.map((o) => [o.id, o.name]))
  const myRelations = relations.data?.filter((r) => r.fromId === c.id || r.toId === c.id) ?? []

  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-4 flex items-center justify-between gap-2">
        <Link to={`/novels/${novel.id}/characters`} className="inline-flex items-center gap-1 text-sm text-muted hover:text-ink">
          <ArrowLeft size={16} /> All characters
        </Link>
        <SaveStatus status={autosave.status} />
      </div>

      <CharacterSheet character={c} onChange={update} />

      <section className="mx-auto mt-10 max-w-3xl">
        <h2 className="mb-3 font-semibold">Notes</h2>
        <ul className="space-y-3">
          {c.fields.map((f, i) => (
            <li key={f.id} className="card p-3 sm:p-4">
              <div className="flex items-center gap-1">
                <input
                  value={f.label}
                  maxLength={100}
                  onChange={(e) => editField(f.id, { label: e.target.value })}
                  placeholder="Field name"
                  aria-label="Field name"
                  className="label min-w-0 flex-1 bg-transparent outline-none placeholder:text-faint"
                />
                <button onClick={() => moveField(i, -1)} disabled={i === 0} className="btn-icon size-7" aria-label={`Move ${f.label || 'field'} up`}>
                  <ArrowUp size={14} />
                </button>
                <button
                  onClick={() => moveField(i, 1)}
                  disabled={i === c.fields.length - 1}
                  className="btn-icon size-7"
                  aria-label={`Move ${f.label || 'field'} down`}
                >
                  <ArrowDown size={14} />
                </button>
                <button
                  onClick={() => setFields(c.fields.filter((x) => x.id !== f.id))}
                  className="btn-icon size-7 hover:text-danger"
                  aria-label={`Remove ${f.label || 'field'}`}
                >
                  <X size={14} />
                </button>
              </div>
              <textarea
                value={f.value}
                onChange={(e) => editField(f.id, { value: e.target.value })}
                rows={Math.min(10, Math.max(2, f.value.split('\n').length))}
                aria-label={f.label || 'Field value'}
                className="mt-1 w-full resize-y bg-transparent text-sm leading-relaxed outline-none"
                placeholder="…"
              />
            </li>
          ))}
        </ul>
        <button onClick={() => setFields([...c.fields, { id: newFieldId(), label: '', value: '' }])} className="btn btn-secondary mt-3">
          <Plus size={16} /> Add field
        </button>
      </section>

      <section className="mx-auto mt-8 max-w-3xl">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-semibold">Relationships</h2>
          <Link to={`/novels/${novel.id}/relationships`} className="btn btn-ghost">
            <Network size={16} /> Open map
          </Link>
        </div>
        {myRelations.length === 0 ? (
          <p className="text-sm text-muted">No relationships yet. Connect characters on the map.</p>
        ) : (
          <ul className="card divide-y divide-line">
            {myRelations.map((r) => {
              const otherId = r.fromId === c.id ? r.toId : r.fromId
              return (
                <li key={r.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                  <Link to={`/novels/${novel.id}/characters/${otherId}`} className="font-medium hover:text-accent">
                    {names.get(otherId)}
                  </Link>
                  <span className="text-muted">{r.label || 'connected'}</span>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      <div className="mx-auto mt-10 max-w-3xl border-t border-line pt-6">
        <button onClick={remove} className="btn btn-danger">
          <Trash2 size={16} /> Move {c.name || 'character'} to the Trash
        </button>
      </div>
    </div>
  )
}
