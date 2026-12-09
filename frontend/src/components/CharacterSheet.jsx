import { ImagePlus, LoaderCircle, Plus, X } from 'lucide-react'
import { CHARACTER_ROLES } from '../config'
import { initials } from '../lib/format'
import { useUpload } from '../lib/useUpload'

// Must match RINGS and DOTS in backend/src/lib/sheet.js.
const RINGS = 4
const DOTS = 5
const SCALE_GROUPS = [
  { group: 'traits', title: 'Temperament' },
  { group: 'bonds', title: 'Standing' },
]
const newId = () => `s-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
// Clicking the filled step again steps back one, so a value can be cleared.
const toggle = (current, picked) => (current === picked ? picked - 1 : picked)

// The character page as a filled-in sheet: header lines, a framed portrait,
// keepsakes, radar wheels and dot scales. `character` holds name, role, summary,
// imageUrl and sheet; every change goes through `onChange(patch)`.
export default function CharacterSheet({ character: c, onChange }) {
  const sheet = c.sheet
  const setSheet = (patch) => onChange({ sheet: { ...sheet, ...patch } })
  const editItem = (key, id, patch) =>
    setSheet({
      [key]: sheet[key].map((item) => (item.id === id ? { ...item, ...patch } : item)),
    })

  return (
    <article className="sheet">
      <header className="sheet-banner">
        <span aria-hidden className="sheet-banner-rule" />
        <h1 className="font-display text-xl font-medium tracking-[0.1em] uppercase sm:text-3xl sm:tracking-[0.18em]">Character sheet</h1>
        <span aria-hidden className="sheet-banner-rule" />
      </header>

      <div className="grid grid-cols-1 gap-x-8 gap-y-3 md:grid-cols-[minmax(0,1fr)_auto]">
        <SheetLine label="Name" value={c.name} onChange={(name) => onChange({ name }, { save: Boolean(name.trim()) })} max={120} big />
        <SheetLine label="Age" value={sheet.age} onChange={(age) => setSheet({ age })} max={40} short />
        <SheetLine label="Also known as" value={sheet.alias} onChange={(alias) => setSheet({ alias })} max={120} placeholder="a nickname, a title…" />
        <SheetLine label="Kind" value={sheet.kind} onChange={(kind) => setSheet({ kind })} max={120} placeholder="human, elf…" short />
        <label className="sheet-line flex-wrap gap-y-2 md:col-span-2">
          <span className="sheet-line-label">Role</span>
          <select value={c.role} onChange={(e) => onChange({ role: e.target.value })} className="sheet-input w-auto pr-6">
            {CHARACTER_ROLES.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>
          <span className="sheet-line-label ml-4 hidden sm:inline">In one line</span>
          <input
            value={c.summary}
            maxLength={2000}
            onChange={(e) => onChange({ summary: e.target.value })}
            placeholder="Who are they, in a sentence?"
            aria-label="In one line"
            className="sheet-input min-w-0 flex-1 basis-full sm:basis-0"
          />
        </label>
      </div>

      <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-[minmax(0,0.9fr)_minmax(0,1.5fr)_minmax(0,1.25fr)]">
        <div className="order-2 grid grid-cols-2 content-start gap-4 md:order-1 md:grid-cols-1 md:gap-6">
          {sheet.keepsakes.map((k) => (
            <Keepsake key={k.id} item={k} onChange={(patch) => editItem('keepsakes', k.id, patch)} />
          ))}
        </div>

        <Portrait name={c.name} imageUrl={c.imageUrl} onChange={(imageUrl) => onChange({ imageUrl })} />

        <div className="order-3 flex flex-col items-center gap-6">
          {sheet.wheels.map((w) => (
            <Wheel key={w.id} wheel={w} onChange={(patch) => editItem('wheels', w.id, patch)} />
          ))}
          <Emblem imageUrl={sheet.emblemUrl} onChange={(emblemUrl) => setSheet({ emblemUrl })} />
        </div>
      </div>

      <div className="mt-10 grid grid-cols-1 gap-10 md:grid-cols-2">
        {SCALE_GROUPS.map(({ group, title }) => (
          <ScaleGroup
            key={group}
            title={title}
            scales={sheet.scales.filter((s) => s.group === group)}
            onEdit={(id, patch) => editItem('scales', id, patch)}
            onRemove={(id) => setSheet({ scales: sheet.scales.filter((s) => s.id !== id) })}
            onAdd={() =>
              setSheet({
                scales: [...sheet.scales, { id: newId(), group, left: '', right: '', value: 0 }],
              })
            }
            canAdd={sheet.scales.length < 30}
          />
        ))}
      </div>
    </article>
  )
}

function SheetLine({ label, value, onChange, max, placeholder, big, short }) {
  return (
    <label className={`sheet-line ${short ? 'md:w-56' : ''}`}>
      <span className="sheet-line-label">{label}</span>
      <input
        value={value}
        maxLength={max}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={`sheet-input min-w-0 flex-1 ${big ? 'text-2xl' : ''}`}
      />
    </label>
  )
}

// A framed picture you click to upload. Used for the portrait, keepsakes and emblem.
function PictureButton({ imageUrl, onChange, label, empty, className = '' }) {
  const upload = useUpload(onChange)
  return (
    <div className={`group relative ${className}`}>
      <button type="button" onClick={upload.open} disabled={upload.busy} aria-label={imageUrl ? `Change ${label}` : `Add ${label}`} className="sheet-picture">
        {imageUrl ? <img src={imageUrl} alt="" className="size-full object-cover" /> : empty}
        <span className="sheet-picture-hint">
          {upload.busy ? <LoaderCircle size={15} className="animate-spin" /> : <ImagePlus size={15} />}
          {imageUrl ? 'Change' : 'Add picture'}
        </span>
      </button>
      {imageUrl && (
        <button type="button" onClick={() => onChange('')} aria-label={`Remove ${label}`} className="sheet-picture-remove">
          <X size={14} />
        </button>
      )}
      <input {...upload.inputProps} />
    </div>
  )
}

function Portrait({ name, imageUrl, onChange }) {
  return (
    <div className="sheet-frame is-portrait order-1 md:order-2">
      <PictureButton
        imageUrl={imageUrl}
        onChange={onChange}
        label="portrait"
        className="aspect-[3/4] w-full"
        empty={<span className="font-display text-7xl text-faint">{initials(name) || '?'}</span>}
      />
    </div>
  )
}

function Keepsake({ item, onChange }) {
  return (
    <div className="flex flex-col">
      <input
        value={item.title}
        maxLength={60}
        onChange={(e) => onChange({ title: e.target.value })}
        aria-label="Keepsake heading"
        placeholder="Heading"
        className="sheet-heading-input"
      />
      <div className="sheet-frame mt-1">
        <PictureButton
          imageUrl={item.imageUrl}
          onChange={(imageUrl) => onChange({ imageUrl })}
          label={item.title || 'picture'}
          className="aspect-[4/5] w-full"
        />
        <input
          value={item.caption}
          maxLength={200}
          onChange={(e) => onChange({ caption: e.target.value })}
          placeholder="name it…"
          aria-label={`${item.title || 'Keepsake'} caption`}
          className="sheet-input mt-1 w-full border-none text-center text-base"
        />
      </div>
    </div>
  )
}

function Emblem({ imageUrl, onChange }) {
  return (
    <div className="flex items-center gap-3">
      <span className="sheet-heading">Emblem</span>
      <div className="sheet-emblem">
        <PictureButton imageUrl={imageUrl} onChange={onChange} label="emblem" className="size-full" />
      </div>
    </div>
  )
}

// Radar wheel: one slice per axis, filled ring by ring from the centre.
const SIZE = 300
const MID = SIZE / 2
const RADIUS = 84
const LABEL_RADIUS = 120

function polar(radius, angle) {
  return [MID + radius * Math.cos(angle), MID + radius * Math.sin(angle)]
}

function cellPath(inner, outer, from, to) {
  const [ox1, oy1] = polar(outer, from)
  const [ox2, oy2] = polar(outer, to)
  if (inner === 0) return `M${MID} ${MID} L${ox1} ${oy1} A${outer} ${outer} 0 0 1 ${ox2} ${oy2} Z`
  const [ix1, iy1] = polar(inner, to)
  const [ix2, iy2] = polar(inner, from)
  return `M${ox1} ${oy1} A${outer} ${outer} 0 0 1 ${ox2} ${oy2} L${ix1} ${iy1} A${inner} ${inner} 0 0 0 ${ix2} ${iy2} Z`
}

function Wheel({ wheel, onChange }) {
  const slice = (Math.PI * 2) / wheel.axes.length
  const angleOf = (i) => i * slice - Math.PI / 2
  const setAxis = (index, patch) =>
    onChange({
      axes: wheel.axes.map((a, i) => (i === index ? { ...a, ...patch } : a)),
    })

  function onKey(event, index, value) {
    const delta = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[event.key]
    if (!delta) return
    event.preventDefault()
    setAxis(index, { value: Math.min(RINGS, Math.max(0, value + delta)) })
  }

  return (
    <div className="flex w-full flex-col items-center">
      <input
        value={wheel.title}
        maxLength={60}
        onChange={(e) => onChange({ title: e.target.value })}
        aria-label="Wheel heading"
        placeholder="Heading"
        className="sheet-heading-input"
      />
      <div className="relative aspect-square w-full max-w-[18rem]">
        <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="size-full overflow-visible">
          {wheel.axes.map((axis, i) => {
            const from = angleOf(i) - slice / 2
            const to = angleOf(i) + slice / 2
            return (
              <g
                key={i}
                role="slider"
                tabIndex={0}
                aria-label={axis.label || `Axis ${i + 1}`}
                aria-valuemin={0}
                aria-valuemax={RINGS}
                aria-valuenow={axis.value}
                onKeyDown={(e) => onKey(e, i, axis.value)}
                className="sheet-wheel-slice"
              >
                {Array.from({ length: RINGS }, (_, r) => (
                  <path
                    key={r}
                    d={cellPath((RADIUS * r) / RINGS, (RADIUS * (r + 1)) / RINGS, from, to)}
                    className={r < axis.value ? 'is-filled' : ''}
                    onClick={() => setAxis(i, { value: toggle(axis.value, r + 1) })}
                  />
                ))}
              </g>
            )
          })}
          {Array.from({ length: RINGS }, (_, r) => (
            <circle key={r} cx={MID} cy={MID} r={(RADIUS * (r + 1)) / RINGS} className="sheet-wheel-ring" />
          ))}
          <circle cx={MID} cy={MID} r={RADIUS + 5} className="sheet-wheel-ring is-outer" />
        </svg>
        {wheel.axes.map((axis, i) => {
          const [x, y] = polar(LABEL_RADIUS, angleOf(i))
          return (
            <input
              key={i}
              value={axis.label}
              maxLength={40}
              onChange={(e) => setAxis(i, { label: e.target.value })}
              aria-label={`Name of axis ${i + 1}`}
              className="sheet-wheel-label"
              style={{
                left: `${(x / SIZE) * 100}%`,
                top: `${(y / SIZE) * 100}%`,
              }}
            />
          )
        })}
      </div>
    </div>
  )
}

function ScaleGroup({ title, scales, onEdit, onRemove, onAdd, canAdd }) {
  return (
    <section>
      <h2 className="sheet-heading mb-3 block text-center">{title}</h2>
      <ul className="space-y-2.5">
        {scales.map((s) => (
          <li key={s.id} className="group grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_1.5rem] items-center gap-1.5 sm:gap-2">
            <input
              value={s.left}
              maxLength={40}
              onChange={(e) => onEdit(s.id, { left: e.target.value })}
              placeholder="this"
              aria-label="Left word"
              className="sheet-input border-none text-right text-base sm:text-[1.15rem]"
            />
            <span className="flex gap-1 sm:gap-1.5" role="group" aria-label={`${s.left || '…'} to ${s.right || '…'}`}>
              {Array.from({ length: DOTS }, (_, d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => onEdit(s.id, { value: toggle(s.value, d + 1) })}
                  aria-label={`${d + 1} of ${DOTS}`}
                  aria-pressed={d < s.value}
                  className={`sheet-dot ${d < s.value ? 'is-filled' : ''}`}
                />
              ))}
            </span>
            <input
              value={s.right}
              maxLength={40}
              onChange={(e) => onEdit(s.id, { right: e.target.value })}
              placeholder="that"
              aria-label="Right word"
              className="sheet-input border-none text-base sm:text-[1.15rem]"
            />
            <button
              type="button"
              onClick={() => onRemove(s.id)}
              aria-label={`Remove ${s.left || 'scale'}`}
              className="btn-icon size-6 opacity-0 group-focus-within:opacity-100 group-hover:opacity-100"
            >
              <X size={13} />
            </button>
          </li>
        ))}
      </ul>
      {canAdd && (
        <button type="button" onClick={onAdd} className="btn btn-ghost mx-auto mt-3 flex text-sm">
          <Plus size={15} /> Add a scale
        </button>
      )}
    </section>
  )
}
