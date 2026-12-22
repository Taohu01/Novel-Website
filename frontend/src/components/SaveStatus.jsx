import { Check, CircleAlert, LoaderCircle } from 'lucide-react'

const STATES = {
  saved: { icon: Check, text: 'Saved', className: 'text-muted' },
  unsaved: { icon: null, text: 'Unsaved changes', className: 'text-faint' },
  saving: { icon: LoaderCircle, text: 'Saving…', className: 'text-muted', spin: true },
  error: { icon: CircleAlert, text: 'Not saved, retrying…', className: 'text-danger' },
}

// `silent` is for a second copy of the same status, so screen readers hear it once.
// Each state brings its own icon and words in (icon swap + text swap); staying in a state moves nothing.
export default function SaveStatus({ status, silent }) {
  const { icon: Icon, text, className, spin } = STATES[status]
  return (
    <span role={silent ? undefined : 'status'} className={`inline-flex items-center gap-1 text-xs whitespace-nowrap ${className}`}>
      {Icon && (
        <span key={`icon-${status}`} className="icon-in">
          <Icon size={14} className={spin ? 'animate-spin' : ''} />
        </span>
      )}
      <span key={status} className="swap-in">
        {text}
      </span>
    </span>
  )
}
