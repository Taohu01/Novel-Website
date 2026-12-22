import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { auth } from '../lib/auth'

const AuthContext = createContext({ user: null, loading: true, error: '', retry: () => {} })

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const ask = useCallback(
    () =>
      auth
        .getUser()
        .then((found) => {
          setUser(found)
          setError('')
        })
        .catch((err) => setError(err.message))
        .finally(() => setLoading(false)),
    [],
  )

  const check = useCallback(() => {
    setLoading(true)
    setError('')
    ask()
  }, [ask])

  useEffect(() => {
    check()
    return auth.onChange(setUser)
  }, [check])

  // The page often opens before the backend is up: keep asking quietly until it answers.
  useEffect(() => {
    if (!error) return
    const timer = setInterval(ask, 2000)
    return () => clearInterval(timer)
  }, [error, ask])

  return <AuthContext.Provider value={{ user, loading, error, retry: check }}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => useContext(AuthContext)
