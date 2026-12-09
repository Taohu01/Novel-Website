import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
import { Router } from 'express'
import { db } from '../lib/db.js'
import { supabase } from '../lib/supabase.js'
import { HttpError, text } from '../lib/validate.js'
import { bearerToken, hashToken, openAccess, requireAuth } from '../middleware/auth.js'

// Local accounts. Only used while Supabase is not configured.
const router = Router()

const SESSION_DAYS = 30
const DUMMY_SALT = randomBytes(16).toString('hex')

const hashPassword = (password, salt) => scryptSync(password, salt, 64)
const publicUser = (user) => ({ id: user.id, email: user.email, name: user.name })

function credentials(body) {
  const email = text(body.email, { field: 'Email', max: 254, required: true }).toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, 'Enter a valid email address.')
  const password = text(body.password, { field: 'Password', max: 200, required: true, trim: false })
  return { email, password }
}

function createSession(user) {
  db.removeWhere('sessions', (s) => Date.parse(s.expiresAt) < Date.now())
  const token = randomBytes(32).toString('hex')
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000).toISOString()
  db.insert('sessions', { userId: user.id, tokenHash: hashToken(token), expiresAt })
  return { token, user: publicUser(user) }
}

router.use((req, _res, next) => {
  if (supabase) throw new HttpError(400, 'This server uses Supabase sign-in.')
  if (openAccess && (req.path === '/register' || req.path === '/login'))
    throw new HttpError(400, 'Sign-in is turned off. Set REQUIRE_LOGIN=true to use accounts.')
  next()
})

router.post('/register', (req, res) => {
  const { email, password } = credentials(req.body)
  if (password.length < 8) throw new HttpError(400, 'Password must be at least 8 characters.')
  if (db.find('users', (u) => u.email === email)) throw new HttpError(409, 'An account with this email already exists.')

  const salt = randomBytes(16).toString('hex')
  const user = db.insert('users', {
    email,
    name: email.split('@')[0],
    passwordSalt: salt,
    passwordHash: hashPassword(password, salt).toString('hex'),
  })
  res.status(201).json(createSession(user))
})

router.post('/login', (req, res) => {
  const { email, password } = credentials(req.body)
  const user = db.find('users', (u) => u.email === email)
  // Hash even when the user does not exist, so timing does not reveal which emails are registered.
  const actual = hashPassword(password, user?.passwordSalt ?? DUMMY_SALT)
  const expected = user ? Buffer.from(user.passwordHash, 'hex') : actual
  if (!user || !timingSafeEqual(actual, expected)) throw new HttpError(401, 'Wrong email or password.')
  res.json(createSession(user))
})

router.post('/logout', (req, res) => {
  const token = bearerToken(req)
  if (token) db.removeWhere('sessions', (s) => s.tokenHash === hashToken(token))
  res.status(204).end()
})

router.get('/me', requireAuth, (req, res) => res.json(req.user))

router.patch('/me', requireAuth, (req, res) => {
  const name = text(req.body.name, { field: 'Name', max: 80, required: true })
  res.json({ ...req.user, ...publicUser(db.update('users', req.user.id, { name })) })
})

export default router
