import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from './api'

// Loads `path` (skips when it is null) and keeps the result in state.
// setData lets a page update the list optimistically after its own writes.
export function useApi(path) {
  const [state, setState] = useState({ data: undefined, error: '', loading: Boolean(path) })
  const latest = useRef(0)

  const load = useCallback(async () => {
    if (!path) return
    const call = ++latest.current
    setState((s) => ({ ...s, loading: true }))
    try {
      const data = await api.get(path)
      if (call === latest.current) setState({ data, error: '', loading: false })
    } catch (err) {
      if (call === latest.current) setState((s) => ({ ...s, error: err.message, loading: false }))
    }
  }, [path])

  useEffect(() => {
    load()
  }, [load])

  const setData = useCallback(
    (update) => setState((s) => ({ ...s, data: typeof update === 'function' ? update(s.data) : update })),
    [],
  )

  return { ...state, reload: load, setData }
}
