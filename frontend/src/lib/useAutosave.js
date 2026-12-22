import { useCallback, useEffect, useRef, useState } from 'react'

// Collects changes and saves them `delay` ms after the last edit.
// Only one save runs at a time, and the next one starts after it has ended, so an
// older change can never land on top of a newer one. A failed save is retried with
// whatever was typed since merged over it. Pending changes are saved when the
// component unmounts, and leaving the page with unsaved changes asks for confirmation.
//   status: 'saved' | 'unsaved' | 'saving' | 'error'
export function useAutosave(save, delay = 1000) {
  const [status, setStatus] = useState('saved')
  const saveRef = useRef(save)
  const pending = useRef(null)
  const timer = useRef(null)
  const running = useRef(null) // the save loop, while it runs
  const retry = useRef(() => {})
  const drained = useRef(null) // called once everything is saved

  useEffect(() => {
    saveRef.current = save
  })

  const flush = useCallback(() => {
    clearTimeout(timer.current)
    timer.current = null
    if (running.current) return running.current // the loop picks up what is pending
    if (!pending.current) return Promise.resolve()

    async function saveAll() {
      while (pending.current) {
        const patch = pending.current
        pending.current = null
        setStatus('saving')
        try {
          await saveRef.current(patch)
        } catch (err) {
          console.error('Save failed', err)
          pending.current = { ...patch, ...pending.current }
          running.current = null
          setStatus('error')
          clearTimeout(timer.current)
          timer.current = setTimeout(() => retry.current(), 5000)
          return
        }
      }
      clearTimeout(timer.current)
      timer.current = null
      running.current = null
      setStatus('saved')
      drained.current?.()
    }
    running.current = saveAll()
    return running.current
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

  // The warning outlives the component when a last save is still on its way (or failing).
  useEffect(() => {
    const warn = (event) => {
      if (pending.current || running.current) {
        event.preventDefault()
        event.returnValue = ''
      }
    }
    drained.current = null
    window.addEventListener('beforeunload', warn)
    return () => {
      const remove = () => window.removeEventListener('beforeunload', warn)
      if (!pending.current && !running.current) return remove()
      drained.current = remove
      flush()
    }
  }, [flush])

  return { status, schedule, flush }
}
