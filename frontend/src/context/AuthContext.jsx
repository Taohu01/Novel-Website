import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { auth } from '../lib/auth'

const AuthContext = createContext({ user: null, loading: true, error: '', retry: () => {} })

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const check = useCallback(() => {
    setLoading(true)
    setError('')
    auth
      .getUser()
      .then(setUser)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    check()
    return auth.onChange(setUser)
  }, [check])

  return <AuthContext.Provider value={{ user, loading, error, retry: check }}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => useContext(AuthContext)
