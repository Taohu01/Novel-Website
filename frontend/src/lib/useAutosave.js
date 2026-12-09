import { useCallback, useEffect, useRef, useState } from 'react'

// Collects changes and saves them `delay` ms after the last edit.
// Saves run one at a time and in order; a failed save is retried. Pending
// changes are saved when the component unmounts, and leaving the page with
// unsaved changes asks for confirmation.
//   status: 'saved' | 'unsaved' | 'saving' | 'error'
export function useAutosave(save, delay = 1000) {
  const [status, setStatus] = useState('saved')
  const saveRef = useRef(save)
  const pending = useRef(null)
  const timer = useRef(null)
  const queue = useRef(Promise.resolve())
  const retry = useRef(() => {})

  useEffect(() => {
    saveRef.current = save
  })

  const flush = useCallback(function flushNow() {
    clearTimeout(timer.current)
    timer.current = null
    if (!pending.current) return queue.current
    const patch = pending.current
    pending.current = null
    setStatus('saving')
    queue.current = queue.current
      .then(() => saveRef.current(patch))
      .then(
        () => {
          if (!pending.current) setStatus('saved')
        },
        (err) => {
          console.error('Save failed', err)
          pending.current = { ...patch, ...pending.current }
          setStatus('error')
          timer.current = setTimeout(() => retry.current(), 5000)
        },
      )
    return queue.current
  }, [])

  useEffect(() => {
    retry.current = flush
  }, [flush])

  const schedule = useCallback(
    (patch) => {
      pending.current = { ...pending.current, ...patch }
      setStatus('unsaved')
      clearTimeout(timer.current)
      timer.current = setTimeout(flush, delay)
    },
    [delay, flush],
  )

  useEffect(() => () => void flush(), [flush])

  useEffect(() => {
    const warn = (event) => {
      if (pending.current || status === 'saving') {
        event.preventDefault()
        event.returnValue = ''
      }
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [status])

  return { status, schedule, flush }
}
