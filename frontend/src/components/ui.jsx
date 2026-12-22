import { CircleAlert, LoaderCircle } from 'lucide-react'
import { GENRES } from '../config'
import { colorFor, initials } from '../lib/format'

export function Loading({ label = 'Loading…' }) {
  return (
    <div role="status" className="loading-in flex items-center justify-center gap-2 py-16 text-sm text-muted">
      <LoaderCircle size={18} className="animate-spin" />
      {label}
    </div>
  )
}

export function ErrorMessage({ message, onRetry }) {
  return (
    <div role="alert" className="rise-in card flex flex-col items-center gap-3 px-6 py-10 text-center">
      <CircleAlert className="text-danger" />
      <p className="text-sm text-muted">{message}</p>
      {onRetry && (
        <button onClick={onRetry} className="btn btn-secondary">
          Try again
        </button>
      )}
    </div>
  )
}

export function EmptyState({ icon: Icon, title, children, action }) {
  return (
    <div className="card flex flex-col items-center gap-3 border-dashed px-6 py-12 text-center">
      {Icon && (
        <span className="flex size-12 items-center justify-center rounded-full bg-accent-soft text-accent">
          <Icon size={22} />
        </span>
      )}
      <h2 className="font-serif text-lg font-semibold">{title}</h2>
      {children && <p className="max-w-sm text-sm text-muted">{children}</p>}
      {action}
    </div>
  )
}

export function PageHeader({ title, description, actions }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="font-serif text-2xl font-semibold sm:text-3xl">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  )
}

export function Avatar({ name, imageUrl, size = 40, className = '' }) {
  const style = { width: size, height: size }
  if (imageUrl) return <img src={imageUrl} alt="" style={style} className={`shrink-0 rounded-full object-cover ${className}`} />
  return (
    <span
      aria-hidden="true"
      style={{ ...style, background: colorFor(name), fontSize: size * 0.38 }}
      className={`flex shrink-0 items-center justify-center rounded-full font-semibold text-white ${className}`}
    >
      {initials(name)}
    </span>
  )
}

// Genre picker. Older novels may hold a lowercase genre ("fantasy"), so match ignoring case.
export function GenreSelect({ value = '', onChange, className = '' }) {
  const current = GENRES.find((g) => g.toLowerCase() === value.toLowerCase()) ?? ''
  return (
    <select value={current} onChange={(e) => onChange(e.target.value)} className={`input mt-1 ${className}`}>
      <option value="">No genre</option>
      {GENRES.map((g) => (
        <option key={g} value={g}>
          {g}
        </option>
      ))}
    </select>
  )
}
