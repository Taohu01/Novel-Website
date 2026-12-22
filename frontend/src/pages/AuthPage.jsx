import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { ErrorMessage, Loading } from '../components/ui'
import { APP_NAME } from '../config'
import { useAuth } from '../context/AuthContext'
import { auth, isLocalAuth } from '../lib/auth'

// mode: 'signin' | 'signup'
export default function AuthPage({ mode }) {
  const isSignUp = mode === 'signup'
  const { user, loading, error: serverError, retry } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)

  if (loading) return <Loading />
  if (serverError)
    return (
      <div className="mx-auto max-w-md px-4 py-16">
        <ErrorMessage message={serverError} onRetry={retry} />
      </div>
    )
  if (user) return <Navigate to="/home" replace />

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setNotice('')
    if (isSignUp && password !== confirm) return setError('Passwords do not match.')

    setBusy(true)
    try {
      const { signedIn } = await (isSignUp ? auth.signUp(email, password) : auth.signIn(email, password))
      if (signedIn) navigate('/home')
      else setNotice('Check your email to confirm your account.')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function handleGoogle() {
    try {
      await auth.signInWithGoogle()
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-4 py-10">
      <Link to="/" className="mb-6 font-serif text-xl font-semibold">
        {APP_NAME}
      </Link>
      <div className="card w-full max-w-sm p-6 shadow-sm sm:p-8">
        <h1 className="font-serif text-2xl font-semibold">{isSignUp ? 'Create your account' : 'Welcome back'}</h1>

        {!isLocalAuth && (
          <>
            <button type="button" onClick={handleGoogle} className="btn btn-secondary mt-6 w-full py-2.5">
              Continue with Google
            </button>
            <div className="my-5 flex items-center gap-3 text-sm text-faint">
              <span className="h-px flex-1 bg-line" />
              or
              <span className="h-px flex-1 bg-line" />
            </div>
          </>
        )}

        <form onSubmit={handleSubmit} className={`space-y-4 ${isLocalAuth ? 'mt-6' : ''}`}>
          <label className="block text-sm font-medium">
            Email
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="input mt-1"
            />
          </label>
          <label className="block text-sm font-medium">
            Password
            <input
              type="password"
              required
              minLength={isSignUp ? 8 : undefined}
              autoComplete={isSignUp ? 'new-password' : 'current-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="input mt-1"
            />
            {isSignUp && <span className="mt-1 block text-xs font-normal text-muted">At least 8 characters.</span>}
          </label>
          {isSignUp && (
            <label className="block text-sm font-medium">
              Confirm password
              <input
                type="password"
                required
                autoComplete="new-password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                className="input mt-1"
              />
            </label>
          )}

          {error && (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          )}
          {notice && (
            <p role="status" className="text-sm text-success">
              {notice}
            </p>
          )}

          <button type="submit" disabled={busy} className="btn btn-primary w-full py-2.5">
            {busy ? 'Please wait…' : isSignUp ? 'Create account' : 'Sign in'}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-muted">
          {isSignUp ? 'Already have an account? ' : 'New here? '}
          <Link to={isSignUp ? '/signin' : '/signup'} className="font-semibold text-accent hover:underline">
            {isSignUp ? 'Sign in' : 'Create an account'}
          </Link>
        </p>
      </div>
      {isLocalAuth && <p className="mt-4 max-w-sm text-center text-xs text-faint">Accounts and writing are stored on this computer.</p>}
    </main>
  )
}
