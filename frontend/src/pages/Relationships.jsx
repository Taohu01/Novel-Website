import { Background, ConnectionMode, Controls, Handle, Position, ReactFlow, useEdgesState, useNodesState } from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { Network, Trash2, Users } from 'lucide-react'
import { useState } from 'react'
import { Link, useOutletContext } from 'react-router-dom'
import { Avatar, EmptyState, ErrorMessage, Loading } from '../components/ui'
import { CHARACTER_ROLES } from '../config'
import { useToast } from '../context/ToastContext'
import { api } from '../lib/api'
import { useApi } from '../lib/useApi'

const roleLabel = Object.fromEntries(CHARACTER_ROLES.map((r) => [r.value, r.label]))

function CharacterNode({ data }) {
  return (
    <div className="flex min-w-36 items-center gap-2 rounded-xl border border-line bg-surface px-3 py-2 shadow-sm">
      <Handle type="source" position={Position.Top} id="top" className="!size-2.5 !border-surface !bg-accent" />
      <Avatar name={data.name} imageUrl={data.imageUrl} size={32} />
      <div className="min-w-0">
        <p className="max-w-40 truncate text-sm font-semibold">{data.name}</p>
        <p className="text-xs text-muted">{roleLabel[data.role]}</p>
      </div>
      <Handle type="source" position={Position.Bottom} id="bottom" className="!size-2.5 !border-surface !bg-accent" />
    </div>
  )
}

const nodeTypes = { character: CharacterNode }

const toNode = (c, i, total) => ({
  id: c.id,
  type: 'character',
  position: c.graph ?? {
    x: Math.round(320 + 280 * Math.cos((2 * Math.PI * i) / total)),
    y: Math.round(240 + 200 * Math.sin((2 * Math.PI * i) / total)),
  },
  data: { name: c.name, imageUrl: c.imageUrl, role: c.role },
})

const toEdge = (r, selectedId) => ({
  id: r.id,
  source: r.fromId,
  target: r.toId,
  label: r.label || undefined,
  style: { stroke: r.id === selectedId ? 'var(--color-accent)' : '#a49c90', strokeWidth: r.id === selectedId ? 2.5 : 1.5 },
  labelStyle: { fontSize: 12, fill: 'var(--color-ink)' },
  labelBgPadding: [6, 3],
  labelBgBorderRadius: 6,
})

export default function Relationships() {
  const { novel } = useOutletContext()
  const characters = useApi(`/novels/${novel.id}/characters`)
  const relations = useApi(`/novels/${novel.id}/relations`)

  const loading = (characters.loading && !characters.data) || (relations.loading && !relations.data)
  const error = characters.error || relations.error
  if (loading) return <Loading />
  if (error && !(characters.data && relations.data))
    return (
      <ErrorMessage
        message={error}
        onRetry={() => {
          characters.reload()
          relations.reload()
        }}
      />
    )

  if (characters.data.length < 2)
    return (
      <EmptyState
        icon={Users}
        title="Add at least two characters"
        action={
          <Link to={`/novels/${novel.id}/characters`} className="btn btn-primary">
            Go to characters
          </Link>
        }
      >
        Then connect them here to map who is who to whom.
      </EmptyState>
    )

  return <Graph novelId={novel.id} characters={characters.data} initialRelations={relations.data} />
}

function Graph({ novelId, characters, initialRelations }) {
  const toast = useToast()
  const [relations, setRelations] = useState(initialRelations)
  const [selectedId, setSelectedId] = useState(null)
  const [nodes, , onNodesChange] = useNodesState(characters.map((c, i) => toNode(c, i, characters.length)))
  const [, , onEdgesChange] = useEdgesState([])
  const edges = relations.map((r) => toEdge(r, selectedId))
  const names = new Map(characters.map((c) => [c.id, c.name]))
  const selected = relations.find((r) => r.id === selectedId)

  async function addRelation(fromId, toId, label = '') {
    if (!fromId || !toId || fromId === toId) return
    try {
      const created = await api.post(`/novels/${novelId}/relations`, { fromId, toId, label })
      setRelations((list) => [...list, created])
      setSelectedId(created.id)
    } catch (err) {
      toast(err.message, { tone: 'error' })
    }
  }

  async function savePosition(_event, node) {
    try {
      await api.patch(`/characters/${node.id}`, { graph: node.position })
    } catch (err) {
      toast(err.message, { tone: 'error' })
    }
  }

  async function saveLabel(relation, label) {
    if (label === relation.label) return
    setRelations((list) => list.map((r) => (r.id === relation.id ? { ...r, label } : r)))
    try {
      await api.patch(`/relations/${relation.id}`, { label })
    } catch (err) {
      toast(err.message, { tone: 'error' })
    }
  }

  async function removeRelation(relation) {
    try {
      await api.delete(`/relations/${relation.id}`)
      setRelations((list) => list.filter((r) => r.id !== relation.id))
      setSelectedId(null)
    } catch (err) {
      toast(err.message, { tone: 'error' })
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_300px]">
      <div className="card h-[60vh] min-h-[420px] overflow-hidden lg:h-[calc(100dvh-260px)]">
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onNodeDragStop={savePosition}
          onConnect={({ source, target }) => addRelation(source, target)}
          onEdgeClick={(_e, edge) => setSelectedId(edge.id)}
          onPaneClick={() => setSelectedId(null)}
          connectionMode={ConnectionMode.Loose}
          deleteKeyCode={null}
          fitView
          fitViewOptions={{ padding: 0.5, maxZoom: 1 }}
          minZoom={0.2}
        >
          <Background gap={24} color="#e4ddd1" />
          <Controls showInteractive={false} />
        </ReactFlow>
      </div>

      <aside className="card h-fit p-4">
        {selected ? (
          <SelectedRelation
            key={selected.id}
            relation={selected}
            names={names}
            onLabel={(label) => saveLabel(selected, label)}
            onDelete={() => removeRelation(selected)}
            onClose={() => setSelectedId(null)}
          />
        ) : (
          <AddRelationForm characters={characters} onAdd={addRelation} />
        )}
      </aside>
    </div>
  )
}

function AddRelationForm({ characters, onAdd }) {
  const [fromId, setFromId] = useState('')
  const [toId, setToId] = useState('')
  const [label, setLabel] = useState('')

  function submit(e) {
    e.preventDefault()
    onAdd(fromId, toId, label.trim())
    setLabel('')
  }

  const options = characters.map((c) => (
    <option key={c.id} value={c.id}>
      {c.name}
    </option>
  ))

  return (
    <form onSubmit={submit} className="space-y-3">
      <h2 className="flex items-center gap-2 font-semibold">
        <Network size={16} /> Connect two characters
      </h2>
      <select value={fromId} onChange={(e) => setFromId(e.target.value)} required aria-label="First character" className="input">
        <option value="">First character…</option>
        {options}
      </select>
      <select value={toId} onChange={(e) => setToId(e.target.value)} required aria-label="Second character" className="input">
        <option value="">Second character…</option>
        {options}
      </select>
      <input value={label} onChange={(e) => setLabel(e.target.value)} maxLength={120} placeholder="How are they related? e.g. sisters" aria-label="Relationship" className="input" />
      <button disabled={!fromId || !toId || fromId === toId} className="btn btn-primary w-full">
        Connect
      </button>
      <p className="text-xs text-muted">You can also drag from one character's dot to another on the map. Click a line to rename or remove it.</p>
    </form>
  )
}

function SelectedRelation({ relation, names, onLabel, onDelete, onClose }) {
  const [label, setLabel] = useState(relation.label)

  return (
    <div className="space-y-3">
      <h2 className="font-semibold">
        {names.get(relation.fromId)} <span className="text-faint">↔</span> {names.get(relation.toId)}
      </h2>
      <label className="block">
        <span className="label">Relationship</span>
        <input
          autoFocus
          value={label}
          maxLength={120}
          onChange={(e) => setLabel(e.target.value)}
          onBlur={() => onLabel(label.trim())}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          placeholder="e.g. rivals, mentor, siblings"
          className="input mt-1"
        />
      </label>
      <div className="flex justify-between">
        <button onClick={onDelete} className="btn btn-danger">
          <Trash2 size={16} /> Remove
        </button>
        <button onClick={onClose} className="btn btn-ghost">
          Done
        </button>
      </div>
    </div>
  )
}
