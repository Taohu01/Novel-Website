import { isSupabaseConfigured, supabase } from './supabase'

// One auth interface, two backends:
// - Supabase Auth, once frontend/.env has the Supabase keys
// - local accounts stored by our own API (backend/.data), until then
export const isLocalAuth = !isSupabaseConfigured

const BASE = import.meta.env.VITE_API_BASE_URL || '/api'
const TOKEN_KEY = 'novel_session'
const listeners = new Set()
const notify = (user) => listeners.forEach((cb) => cb(user))

const tokenStore = {
  get() {
    try {
      return localStorage.getItem(TOKEN_KEY)
    } catch {
      return null
    }
  },
  set(token) {
    try {
      if (token) localStorage.setItem(TOKEN_KEY, token)
      else localStorage.removeItem(TOKEN_KEY)
    } catch {
      // storage blocked: the session just will not survive a reload
    }
  },
}

async function authRequest(path, body) {
  let res
  try {
    res = await fetch(`${BASE}/auth${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
  } catch {
    throw new Error('Cannot reach the server. Is the backend running?')
  }
  const json = await res.json().catch(() => null)
  if (!res.ok) throw new Error(json?.error || `Request failed (${res.status})`)
  return json
}

const localAuth = {
  // Always asks the server: when sign-in is turned off it answers without a token.
  async getUser() {
    const token = tokenStore.get()
    let res
    try {
      res = await fetch(`${BASE}/auth/me`, { headers: token ? { Authorization: `Bearer ${token}` } : {} })
    } catch {
      throw new Error('Cannot reach the server. Is the backend running?')
    }
    if (res.status === 401) {
      tokenStore.set(null)
      return null
    }
    // The dev server answers 500 for the API while the backend is still starting.
    if (!res.ok) throw new Error('The server is not ready yet. Trying again…')
    return res.json()
  },
  async getToken() {
    return tokenStore.get()
  },
  async signIn(email, password) {
    const { token, user } = await authRequest('/login', { email, password })
    tokenStore.set(token)
    notify(user)
    return { signedIn: true }
  },
  async signUp(email, password) {
    const { token, user } = await authRequest('/register', { email, password })
    tokenStore.set(token)
    notify(user)
    return { signedIn: true }
  },
  async signInWithGoogle() {
    throw new Error('Google sign-in becomes available once Supabase is set up.')
  },
  async signOut() {
    const token = tokenStore.get()
    tokenStore.set(null)
    notify(null)
    if (token) {
      fetch(`${BASE}/auth/logout`, { method: 'POST', headers: { Authorization: `Bearer ${token}` } }).catch(() => {})
    }
  },
  // Called by the API client when the server rejects the token.
  expire() {
    tokenStore.set(null)
    notify(null)
  },
  onChange(cb) {
    listeners.add(cb)
    return () => listeners.delete(cb)
  },
}

const toUser = (u) => (u ? { id: u.id, email: u.email, name: u.user_metadata?.name || u.email.split('@')[0] } : null)

const supabaseAuth = {
  async getUser() {
    const { data } = await supabase.auth.getSession()
    return toUser(data.session?.user)
  },
  async getToken() {
    const { data } = await supabase.auth.getSession()
    return data.session?.access_token ?? null
  },
  async signIn(email, password) {
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) throw error
    return { signedIn: true }
  },
  async signUp(email, password) {
    const { data, error } = await supabase.auth.signUp({ email, password })
    if (error) throw error
    // No session means Supabase is waiting for the email confirmation link.
    return { signedIn: Boolean(data.session) }
  },
  async signInWithGoogle() {
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}/home` },
    })
    if (error) throw error
  },
  async signOut() {
    await supabase.auth.signOut()
  },
  expire() {
    supabase.auth.signOut()
  },
  onChange(cb) {
    const { data } = supabase.auth.onAuthStateChange((_event, session) => cb(toUser(session?.user)))
    return () => data.subscription.unsubscribe()
  },
}

export const auth = isLocalAuth ? localAuth : supabaseAuth
