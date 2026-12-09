import { createHash } from 'node:crypto'
import { db } from '../lib/db.js'
import { supabase } from '../lib/supabase.js'

export const hashToken = (token) => createHash('sha256').update(token).digest('hex')

export const bearerToken = (req) => req.headers.authorization?.replace(/^Bearer\s+/i, '').trim() || null

// No sign-in while the app runs only on this computer: every request belongs to
// one built-in owner account. Set REQUIRE_LOGIN=true (or configure Supabase) to
// turn accounts on; the server then also stops limiting itself to this computer.
export const openAccess = !supabase && process.env.REQUIRE_LOGIN !== 'true'

const OWNER_ID = 'local-owner'

function owner() {
  const user = db.get('users', OWNER_ID) ?? db.insert('users', { id: OWNER_ID, email: '', name: 'Writer' })
  return { id: user.id, email: user.email, name: user.name, openAccess: true }
}

// Accepts a Supabase access token when Supabase is configured, otherwise a
// session token issued by /api/auth (local accounts stored in the local database).
export async function requireAuth(req, res, next) {
  if (openAccess) {
    req.user = owner()
    return next()
  }

  const token = bearerToken(req)
  if (!token) return res.status(401).json({ error: 'Please sign in.' })

  if (supabase) {
    const { data, error } = await supabase.auth.getUser(token)
    if (error || !data.user) return res.status(401).json({ error: 'Your session has expired. Please sign in again.' })
    req.user = { id: data.user.id, email: data.user.email, name: data.user.user_metadata?.name || '' }
    return next()
  }

  const tokenHash = hashToken(token)
  const session = db.find('sessions', (s) => s.tokenHash === tokenHash)
  const user = session && Date.parse(session.expiresAt) > Date.now() && db.get('users', session.userId)
  if (!user) return res.status(401).json({ error: 'Your session has expired. Please sign in again.' })

  req.user = { id: user.id, email: user.email, name: user.name }
  next()
}
