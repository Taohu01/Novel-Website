import 'dotenv/config'
import cors from 'cors'
import express from 'express'
import rateLimit from 'express-rate-limit'
import helmet from 'helmet'
import { DATA_DIR } from './lib/db.js'
import { purgeExpired } from './lib/purge.js'
import { supabase } from './lib/supabase.js'
import { UPLOAD_DIR, useLocalUploads } from './lib/uploads.js'
import { HttpError } from './lib/validate.js'
import { openAccess, requireAuth } from './middleware/auth.js'
import analysisRouter from './routes/analysis.js'
import authRouter from './routes/auth.js'
import boardRouter from './routes/board.js'
import chaptersRouter from './routes/chapters.js'
import charactersRouter from './routes/characters.js'
import diaryRouter from './routes/diary.js'
import mediaRouter from './routes/media.js'
import moneyRouter from './routes/money.js'
import notesRouter from './routes/notes.js'
import novelsRouter from './routes/novels.js'
import relationsRouter from './routes/relations.js'
import statsRouter from './routes/stats.js'
import trashRouter from './routes/trash.js'

const app = express()
const PORT = process.env.PORT || 4000
const origins = (process.env.CORS_ORIGIN || 'http://localhost:5173').split(',')

app.use(helmet())

// Without sign-in the only protection is that requests come from this computer. A web page can
// point its own domain name at 127.0.0.1 (DNS rebinding), so the name asked for has to be local too.
const LOCAL_NAMES = ['localhost', '127.0.0.1', '[::1]']
if (openAccess) {
  app.use((req, res, next) => {
    if (LOCAL_NAMES.includes((req.headers.host || '').replace(/:\d+$/, '').toLowerCase())) return next()
    res.status(403).json({ error: 'This app only answers on this computer.' })
  })
}
app.use(cors({ origin: origins, credentials: true }))
app.use(express.json({ limit: '5mb' }))
app.use('/api', rateLimit({ windowMs: 60_000, limit: 600, standardHeaders: true, legacyHeaders: false }))

app.get('/api/health', (_req, res) =>
  res.json({ ok: true, auth: supabase ? 'supabase' : openAccess ? 'none' : 'local', storage: useLocalUploads ? 'local' : 'cloudinary' }),
)

// Uploaded images (unguessable names). Public so <img> tags work without a token.
if (useLocalUploads) app.use('/api/uploads', express.static(UPLOAD_DIR, { index: false, fallthrough: false }))

// Sign-in attempts are limited separately to slow down password guessing.
app.use(
  '/api/auth',
  rateLimit({ windowMs: 15 * 60_000, limit: 30, skip: (req) => req.method === 'GET', standardHeaders: true, legacyHeaders: false }),
  authRouter,
)
app.use('/api/media', requireAuth, mediaRouter)
for (const router of [novelsRouter, chaptersRouter, charactersRouter, relationsRouter, notesRouter, boardRouter, diaryRouter, moneyRouter, analysisRouter, trashRouter, statsRouter]) {
  app.use('/api', requireAuth, router)
}

app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found.' }))

// eslint-disable-next-line no-unused-vars
app.use((err, _req, res, _next) => {
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message })
  if (err.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ error: 'File too large (max 5 MB).' })
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'Too much text in one save.' })
  if (err.status === 404) return res.status(404).json({ error: 'Not found.' })
  console.error(err)
  res.status(500).json({ error: 'Something went wrong on the server.' })
})

purgeExpired()

// Without sign-in, anyone who can reach the API can read and change everything,
// so it only accepts connections from this computer.
const HOST = openAccess ? '127.0.0.1' : process.env.HOST

app.listen(PORT, HOST, () => {
  console.log(`API listening on http://${HOST || 'localhost'}:${PORT}`)
  const authMode = supabase ? 'Supabase' : openAccess ? 'no sign-in, this computer only' : 'local accounts'
  console.log(`Data folder: ${DATA_DIR} (auth: ${authMode}, images: ${useLocalUploads ? 'local' : 'Cloudinary'})`)
})
