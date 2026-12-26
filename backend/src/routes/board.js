import { Router } from 'express'
import { isCloudinaryConfigured } from '../lib/cloudinary.js'
import { db } from '../lib/db.js'
import { HttpError, oneOf, text } from '../lib/validate.js'

const router = Router()

// Keep in step with frontend/src/lib/board.js.
const LIMITS = { elements: 500, connectors: 500, text: 2000, label: 120, totalText: 200_000, coord: 50_000, minSize: 16, maxSize: 4000, link: 500, alt: 300, comment: 1000 }
const TYPES = ['sticky', 'text', 'shape', 'frame', 'image']
const SHAPES = ['rect', 'round', 'ellipse', 'diamond']
const COLORS = ['butter', 'peach', 'rose', 'mint', 'sky', 'lilac', 'sand', 'paper']
const SIZES = ['s', 'm', 'l']
const SIDES = ['t', 'r', 'b', 'l']
const ARROWS = ['none', 'end', 'both']

const ID = /^[A-Za-z0-9_-]{1,40}$/
// A picture can only be one this app stored itself: a file from /api/media/upload, or the configured Cloudinary account.
const LOCAL_PICTURE = /^\/api\/uploads\/[0-9a-f-]{36}\.(png|jpg|webp|gif)$/
const CLOUD_PICTURE = isCloudinaryConfigured ? `https://res.cloudinary.com/${process.env.CLOUDINARY_CLOUD_NAME}/image/upload/` : null

function pictureUrl(value) {
  const ok =
    typeof value === 'string' &&
    (LOCAL_PICTURE.test(value) || (CLOUD_PICTURE && value.startsWith(CLOUD_PICTURE) && value.length <= 500 && /^[\w\-./:%]+$/.test(value)))
  if (!ok) throw new HttpError(400, 'A picture must be one uploaded to this app.')
  return value
}

function number(value, field, min, max) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) {
    throw new HttpError(400, `${field} must be a number from ${min} to ${max}.`)
  }
  return value
}

function list(value, field, max) {
  if (!Array.isArray(value) || value.length > max) throw new HttpError(400, `${field} must be a list of at most ${max}.`)
  if (!value.every((item) => typeof item === 'object' && item !== null && !Array.isArray(item))) throw new HttpError(400, `${field} must hold objects.`)
  return value
}

const required = (value, options, field) => oneOf(value ?? null, options, field)

// Lock, link, comment and alternative text are optional: an empty one is simply not stored.
function locked(value) {
  if (value !== undefined && value !== null && typeof value !== 'boolean') throw new HttpError(400, 'Locked must be true or left out.')
  return value === true
}

// A link is opened by whoever presses it, so it can only be an ordinary web address.
function link(value) {
  if (value === undefined || value === null || value === '') return ''
  let url = null
  try {
    if (typeof value === 'string' && value.length <= LIMITS.link && /^https?:\/\//i.test(value)) url = new URL(value)
  } catch {
    // not an address
  }
  if (!url || url.username || url.password) throw new HttpError(400, `A link must be an http or https address of at most ${LIMITS.link} characters.`)
  return value
}

function parseBoard(body) {
  const ids = new Set()
  function id(value) {
    if (typeof value !== 'string' || !ID.test(value)) throw new HttpError(400, 'Every id must be 1 to 40 letters, digits, - or _.')
    if (ids.has(value)) throw new HttpError(400, 'Ids must be unique.')
    ids.add(value)
    return value
  }

  let total = 0
  const elements = list(body?.elements, 'Elements', LIMITS.elements).map((e) => {
    const type = required(e.type, TYPES, 'Type')
    const words = type === 'image' ? '' : text(e.text ?? '', { field: 'Text', max: LIMITS.text, trim: false })
    const comment = text(e.comment ?? '', { field: 'Comment', max: LIMITS.comment, trim: false })
    const alt = type === 'image' ? text(e.alt ?? '', { field: 'Alternative text', max: LIMITS.alt, trim: false }) : ''
    const address = link(e.link)
    total += words.length + comment.length + alt.length
    return {
      id: id(e.id),
      type,
      x: number(e.x, 'x', -LIMITS.coord, LIMITS.coord),
      y: number(e.y, 'y', -LIMITS.coord, LIMITS.coord),
      w: number(e.w, 'Width', LIMITS.minSize, LIMITS.maxSize),
      h: number(e.h, 'Height', LIMITS.minSize, LIMITS.maxSize),
      text: words,
      color: required(e.color, COLORS, 'Colour'),
      size: required(e.size, SIZES, 'Text size'),
      ...(type === 'shape' ? { shape: required(e.shape, SHAPES, 'Shape') } : {}),
      ...(type === 'image' ? { url: pictureUrl(e.url) } : {}),
      ...(locked(e.locked) ? { locked: true } : {}),
      ...(address ? { link: address } : {}),
      ...(comment ? { comment } : {}),
      ...(alt ? { alt } : {}),
    }
  })
  if (total > LIMITS.totalText) throw new HttpError(400, `The board holds too much text (max ${LIMITS.totalText} characters).`)

  const elementIds = new Set(ids)
  const end = (value) => {
    if (!elementIds.has(value)) throw new HttpError(400, 'A connector must join two elements on the board.')
    return value
  }
  const connectors = list(body.connectors, 'Connectors', LIMITS.connectors).map((c) => {
    if (c.from === c.to) throw new HttpError(400, 'A connector must join two different elements.')
    return {
      id: id(c.id),
      from: end(c.from),
      to: end(c.to),
      fromSide: required(c.fromSide, SIDES, 'Side'),
      toSide: required(c.toSide, SIDES, 'Side'),
      arrow: required(c.arrow, ARROWS, 'Arrow'),
      label: text(c.label ?? '', { field: 'Label', max: LIMITS.label, trim: false }),
    }
  })
  return { elements, connectors }
}

const publicBoard = ({ rev, elements, connectors }) => ({ rev, elements, connectors })
const mine = (req) => db.find('boards', (b) => b.userId === req.user.id)

// The user's board on /notes: one document, saved as a whole.
router.get('/board', (req, res) => res.json(publicBoard(mine(req) ?? { rev: 0, elements: [], connectors: [] })))

// `rev` is the revision this save was based on. A save based on an older copy (another tab
// saved since) is refused with 409, so it can never overwrite work it has not seen.
router.put('/board', (req, res) => {
  const fields = parseBoard(req.body)
  const existing = mine(req)
  const rev = existing?.rev ?? 0
  if (req.body.rev !== rev) return res.status(409).json({ error: 'The board was changed somewhere else since this copy was loaded.', rev })
  const saved = existing
    ? db.update('boards', existing.id, { ...fields, rev: rev + 1 })
    : db.insert('boards', { userId: req.user.id, ...fields, rev: 1 })
  res.json({ rev: saved.rev })
})

export default router
