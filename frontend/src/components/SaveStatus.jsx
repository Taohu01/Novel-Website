import { Check, CircleAlert, LoaderCircle } from 'lucide-react'

const STATES = {
  saved: { icon: Check, text: 'Saved', className: 'text-muted' },
  unsaved: { icon: null, text: 'Unsaved changes', className: 'text-faint' },
  saving: { icon: LoaderCircle, text: 'Saving…', className: 'text-muted', spin: true },
  error: { icon: CircleAlert, text: 'Not saved, retrying…', className: 'text-danger' },
}

export default function SaveStatus({ status }) {
  const { icon: Icon, text, className, spin } = STATES[status]
  return (
    <span role="status" className={`inline-flex items-center gap-1 text-xs whitespace-nowrap ${className}`}>
      {Icon && <Icon size={14} className={spin ? 'animate-spin' : ''} />}
      {text}
    </span>
  )
}
