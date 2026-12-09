import { Navigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { ErrorMessage, Loading } from './ui'

export default function ProtectedRoute({ children }) {
  const { user, loading, error, retry } = useAuth()
  if (loading) return <Loading />
  if (error)
    return (
      <div className="mx-auto max-w-md px-4 py-16">
        <ErrorMessage message={error} onRetry={retry} />
      </div>
    )
  return user ? children : <Navigate to="/signin" replace />
}
