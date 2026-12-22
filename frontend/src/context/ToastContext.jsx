import { X } from 'lucide-react'
import { createContext, useCallback, useContext, useState } from 'react'
import { reducedMotion } from '../lib/motion'

const ToastContext = createContext(() => {})
let nextId = 1

// toast('Moved to Trash', { action: { label: 'Undo', onClick } })
export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])

  const remove = useCallback((id) => setToasts((list) => (list.some((t) => t.id === id) ? list.filter((t) => t.id !== id) : list)), [])

  // A dismissed toast stops working at once and slips away; it is taken out when that has played.
  const dismiss = useCallback(
    (id) => {
      if (reducedMotion()) return remove(id)
      setToasts((list) => list.map((t) => (t.id === id ? { ...t, leaving: true } : t)))
      setTimeout(() => remove(id), 500)
    },
    [remove],
  )

  const toast = useCallback(
    (message, { action, tone = 'default', duration = 6000 } = {}) => {
      const id = nextId++
      setToasts((list) => [...list.slice(-2), { id, message, action, tone }])
      setTimeout(() => dismiss(id), duration)
    },
    [dismiss],
  )

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex flex-col items-center gap-2 px-4">
        {toasts.map((t) => (
          <div
            key={t.id}
            inert={t.leaving}
            onAnimationEnd={t.leaving ? () => remove(t.id) : undefined}
            className={`${t.leaving ? 'toast-out' : 'toast-in pointer-events-auto'} flex w-full max-w-md items-center gap-3 rounded-lg px-4 py-3 text-sm text-white shadow-lg ${
              t.tone === 'error' ? 'bg-danger' : 'bg-ink'
            }`}
          >
            <span className="min-w-0 flex-1">{t.message}</span>
            {t.action && (
              <button
                onClick={() => {
                  dismiss(t.id)
                  t.action.onClick()
                }}
                className="font-semibold text-sky-200 hover:underline"
              >
                {t.action.label}
              </button>
            )}
            <button onClick={() => dismiss(t.id)} aria-label="Dismiss" className="text-white/60 hover:text-white">
              <X size={16} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export const useToast = () => useContext(ToastContext)
