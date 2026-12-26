// The board on /notes: its limits, what a new element looks like, and every change made to it.
// Plain functions on plain data ({ elements, connectors }), so they are tested from backend/test.
// Elements are listed back to front; nothing here changes an object in place.

// Keep in step with backend/src/routes/board.js.
export const LIMITS = { elements: 500, connectors: 500, text: 2000, label: 120, totalText: 200_000, coord: 50_000, minSize: 16, maxSize: 4000, link: 500, alt: 300, comment: 1000 }
export const TYPES = ['sticky', 'text', 'shape', 'frame', 'image']
export const SHAPES = ['rect', 'round', 'ellipse', 'diamond']
export const COLORS = ['butter', 'peach', 'rose', 'mint', 'sky', 'lilac', 'sand', 'paper']
export const SIZES = ['s', 'm', 'l']
export const SIDES = ['t', 'r', 'b', 'l']
export const ARROWS = ['none', 'end', 'both']
// Kept in step with the upload route by hand: what it takes, and how large.
export const PICTURE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif']
export const PICTURE_BYTES = 5 * 1024 * 1024

export const EMPTY_BOARD = { elements: [], connectors: [] }
export const MIN_SIZE = 40
export const hasText = (type) => type !== 'image'
// Colour is for everything but pictures and plain text; text size for everything but pictures and frames.
export const tinted = (type) => type !== 'image' && type !== 'text'
export const worded = (type) => type !== 'image' && type !== 'frame'
export const ELEMENT_NAME = { sticky: 'Sticky note', text: 'Text', shape: 'Shape', frame: 'Frame', image: 'Picture' }

const NEW = {
  sticky: { w: 180, h: 180, color: 'butter' },
  text: { w: 240, h: 48, color: 'paper' },
  shape: { w: 180, h: 120, color: 'mint' },
  frame: { w: 560, h: 380, color: 'sand' },
  image: { w: 240, h: 180, color: 'paper' },
}

export const newId = () => crypto.randomUUID().replaceAll('-', '').slice(0, 16)

const clamp = (n, min, max) => Math.min(max, Math.max(min, n))

// Whole numbers inside the limits the server accepts.
export function fit(el) {
  const w = clamp(Math.round(el.w), MIN_SIZE, LIMITS.maxSize)
  const h = clamp(Math.round(el.h), MIN_SIZE, LIMITS.maxSize)
  const x = clamp(Math.round(el.x), -LIMITS.coord, LIMITS.coord)
  const y = clamp(Math.round(el.y), -LIMITS.coord, LIMITS.coord)
  return w === el.w && h === el.h && x === el.x && y === el.y ? el : { ...el, x, y, w, h }
}

// A new element with its middle at `at`.
export function createElement(type, at, more = {}) {
  const el = { id: newId(), type, text: '', size: 'm', ...NEW[type], ...more }
  return fit({ ...el, x: at.x - el.w / 2, y: at.y - el.h / 2 })
}

// A picture keeps its proportions and starts no larger than `max` on its longer side.
export function pictureSize(width, height, max = 360) {
  const scale = Math.min(1, max / Math.max(width, height, 1))
  return { w: Math.max(MIN_SIZE, Math.round(width * scale)), h: Math.max(MIN_SIZE, Math.round(height * scale)) }
}

// A comment and a picture's alternative text count towards the board's text, like what is written on an element.
const textTotal = (elements) => elements.reduce((sum, e) => sum + e.text.length + (e.comment?.length ?? 0) + (e.alt?.length ?? 0), 0)

// How much more the board can take before the server would refuse it.
export function room(doc) {
  return {
    elements: LIMITS.elements - doc.elements.length,
    connectors: LIMITS.connectors - doc.connectors.length,
    text: LIMITS.totalText - textTotal(doc.elements),
  }
}

export function fits(doc, elements, connectors = []) {
  const left = room(doc)
  return elements.length <= left.elements && connectors.length <= left.connectors && textTotal(elements) <= left.text
}

export function add(doc, elements, connectors = []) {
  return { elements: [...doc.elements, ...elements], connectors: [...doc.connectors, ...connectors] }
}

// Copies with fresh ids, moved by (dx, dy). Only connectors with both ends among the copies come along.
// A copy of a locked element is not locked.
export function copies(elements, connectors, dx = 0, dy = 0) {
  const ids = new Map(elements.map((e) => [e.id, newId()]))
  return {
    elements: elements.map(({ locked: _locked, ...e }) => fit({ ...e, id: ids.get(e.id), x: e.x + dx, y: e.y + dy })),
    connectors: connectors
      .filter((c) => ids.has(c.from) && ids.has(c.to))
      .map((c) => ({ ...c, id: newId(), from: ids.get(c.from), to: ids.get(c.to) })),
  }
}

// The chosen elements and the connectors that run between them.
export function pick(doc, ids) {
  return {
    elements: doc.elements.filter((e) => ids.has(e.id)),
    connectors: doc.connectors.filter((c) => ids.has(c.from) && ids.has(c.to)),
  }
}

// A locked element stays as it is and where it is: nothing below moves, changes, restacks or removes it.
// It can still be selected, copied, commented on and unlocked (mark).

// Removing an element removes the connectors attached to it.
export function remove(doc, elementIds, connectorIds = new Set()) {
  const gone = new Set(doc.elements.filter((e) => elementIds.has(e.id) && !e.locked).map((e) => e.id))
  return {
    elements: doc.elements.filter((e) => !gone.has(e.id)),
    connectors: doc.connectors.filter((c) => !connectorIds.has(c.id) && !gone.has(c.from) && !gone.has(c.to)),
  }
}

// `to` is 'front' or 'back' (all the way), 'forward' or 'backward' (one step). Frames lie under
// everything else, so a step is past the nearest element of the same kind.
export function restack(doc, ids, to) {
  const chosen = (e) => ids.has(e.id) && !e.locked
  if (to === 'front' || to === 'back') {
    const picked = doc.elements.filter(chosen)
    const rest = doc.elements.filter((e) => !chosen(e))
    return { ...doc, elements: to === 'front' ? [...rest, ...picked] : [...picked, ...rest] }
  }
  const list = to === 'forward' ? doc.elements.toReversed() : [...doc.elements]
  for (let i = 1; i < list.length; i++) {
    if (!chosen(list[i])) continue
    let j = i - 1
    while (j >= 0 && (list[j].type === 'frame') !== (list[i].type === 'frame')) j--
    if (j >= 0 && !chosen(list[j])) list.splice(j, 0, ...list.splice(i, 1))
  }
  return { ...doc, elements: to === 'forward' ? list.reverse() : list }
}

export function patchElements(doc, ids, patch) {
  return { ...doc, elements: doc.elements.map((e) => (ids.has(e.id) && !e.locked ? fit({ ...e, ...patch }) : e)) }
}

// The look of one element, to give to others: only what each kind has.
export function styleOf(el) {
  return { ...(tinted(el.type) ? { color: el.color } : {}), ...(worded(el.type) ? { size: el.size } : {}) }
}

export function applyStyle(doc, ids, style) {
  const elements = doc.elements.map((e) => {
    if (!ids.has(e.id) || e.locked) return e
    const color = style.color && tinted(e.type) ? style.color : e.color
    const size = style.size && worded(e.type) ? style.size : e.size
    return color === e.color && size === e.size ? e : { ...e, color, size }
  })
  return elements.some((e, i) => e !== doc.elements[i]) ? { ...doc, elements } : doc
}

// ---------- Lock, link, comment and alternative text ----------
// Each is stored only while it holds something, so a board that has none is saved exactly as before.

// What was typed as a link, as a whole http(s) address: '' for nothing, null when it cannot be one.
// "example.com" gets https:// in front; any other scheme (javascript:, data:, mailto:) is refused.
export function readLink(typed) {
  const value = String(typed ?? '').trim()
  if (!value) return ''
  const whole = /^https?:\/\//i.test(value)
  if (!whole && /^[a-z][a-z0-9+.-]*:(?!\d)/i.test(value)) return null
  const url = parseUrl(whole ? value : `https://${value}`)
  if (!url || url.username || url.password || (!whole && !url.hostname.includes('.') && url.hostname !== 'localhost')) return null
  return isLink(url.href) ? url.href : null
}

function parseUrl(value) {
  try {
    return new URL(value)
  } catch {
    return null
  }
}

// What may be put in an href: checked again wherever a link is drawn or pasted in.
export function isLink(value) {
  if (typeof value !== 'string' || value.length > LIMITS.link || !/^https?:\/\//i.test(value)) return false
  const url = parseUrl(value)
  return Boolean(url) && !url.username && !url.password
}

// Sets or clears (with '' or false) 'locked', 'link', 'comment' or 'alt' on the chosen elements.
export function mark(doc, ids, key, value) {
  const elements = doc.elements.map((e) => {
    if (!ids.has(e.id) || (e[key] ?? '') === (value || '')) return e
    if ((e.locked && key !== 'locked' && key !== 'comment') || (key === 'alt' && e.type !== 'image')) return e
    const { [key]: _was, ...rest } = e
    return value ? { ...rest, [key]: value } : rest
  })
  return elements.some((e, i) => e !== doc.elements[i]) ? { ...doc, elements } : doc
}

export function patchConnectors(doc, ids, patch) {
  return { ...doc, connectors: doc.connectors.map((c) => (ids.has(c.id) ? { ...c, ...patch } : c)) }
}

const holds = (frame, e) => {
  const cx = e.x + e.w / 2
  const cy = e.y + e.h / 2
  return cx >= frame.x && cx <= frame.x + frame.w && cy >= frame.y && cy <= frame.y + frame.h
}

// What a moving frame takes with it: every element whose middle lies inside it, and so on
// through frames inside frames. Elements that are moving anyway are left out.
export function carried(elements, movingIds) {
  const found = new Set()
  let frames = elements.filter((e) => e.type === 'frame' && movingIds.has(e.id) && !e.locked)
  while (frames.length) {
    const next = []
    for (const e of elements) {
      if (e.locked || movingIds.has(e.id) || found.has(e.id)) continue
      if (frames.some((f) => holds(f, e))) {
        found.add(e.id)
        if (e.type === 'frame') next.push(e)
      }
    }
    frames = next
  }
  return found
}

// `positions` holds new top-left corners by id. `alongIds` move as far as the first frame among them did.
export function move(doc, positions, alongIds = new Set()) {
  let by = null
  if (alongIds.size) {
    const frame = doc.elements.find((e) => e.type === 'frame' && positions.has(e.id) && !e.locked)
    if (frame) {
      const to = fit({ ...frame, ...positions.get(frame.id) })
      by = { x: to.x - frame.x, y: to.y - frame.y }
    }
  }
  return {
    ...doc,
    elements: doc.elements.map((e) => {
      if (e.locked) return e
      if (positions.has(e.id)) return fit({ ...e, ...positions.get(e.id) })
      if (by && alongIds.has(e.id)) return fit({ ...e, x: e.x + by.x, y: e.y + by.y })
      return e
    }),
  }
}

export function nudge(doc, ids, dx, dy) {
  const positions = new Map(doc.elements.filter((e) => ids.has(e.id)).map((e) => [e.id, { x: e.x + dx, y: e.y + dy }]))
  return move(doc, positions, carried(doc.elements, ids))
}

export function bounds(elements) {
  if (!elements.length) return null
  const x = Math.min(...elements.map((e) => e.x))
  const y = Math.min(...elements.map((e) => e.y))
  return { x, y, w: Math.max(...elements.map((e) => e.x + e.w)) - x, h: Math.max(...elements.map((e) => e.y + e.h)) - y }
}

// The frame an element sits in: the topmost one that holds its middle.
export function frameAround(elements, el) {
  return elements.findLast((f) => f.type === 'frame' && f.id !== el.id && holds(f, el)) ?? null
}

// Lines the chosen elements up. One element is placed within the frame it sits in (the board has no
// page); several within the box around them all. `how` is left, centre, right, top, middle or bottom,
// or 'across' / 'down' to space three or more evenly between the outer two.
// A frame takes what it carries with it, as in move().
export function align(doc, ids, how) {
  const chosen = doc.elements.filter((e) => ids.has(e.id))
  const box = chosen.length === 1 ? frameAround(doc.elements, chosen[0]) : bounds(chosen)
  if (!box) return doc
  const to = new Map()
  if (how === 'across' || how === 'down') {
    if (chosen.length < 3) return doc
    const [at, len] = how === 'across' ? ['x', 'w'] : ['y', 'h']
    const row = chosen.toSorted((a, b) => a[at] + a[len] / 2 - (b[at] + b[len] / 2))
    const gap = (box[len] - row.reduce((sum, e) => sum + e[len], 0)) / (row.length - 1)
    let next = box[at]
    for (const e of row) {
      to.set(e.id, { [at]: next })
      next += e[len] + gap
    }
  } else {
    for (const e of chosen) {
      const places = {
        left: { x: box.x },
        centre: { x: box.x + (box.w - e.w) / 2 },
        right: { x: box.x + box.w - e.w },
        top: { y: box.y },
        middle: { y: box.y + (box.h - e.h) / 2 },
        bottom: { y: box.y + box.h - e.h },
      }
      to.set(e.id, places[how])
    }
  }
  const by = new Map() // how far each element goes
  for (const e of chosen) {
    if (e.locked) continue
    const next = fit({ ...e, ...to.get(e.id) })
    by.set(e.id, { x: next.x - e.x, y: next.y - e.y })
  }
  for (const frame of chosen) {
    if (frame.type !== 'frame' || !by.has(frame.id)) continue
    const others = doc.elements.filter((e) => e === frame || !ids.has(e.id))
    for (const id of carried(others, new Set([frame.id]))) if (!by.has(id)) by.set(id, by.get(frame.id))
  }
  if ([...by.values()].every((d) => !d.x && !d.y)) return doc
  return { ...doc, elements: doc.elements.map((e) => (by.has(e.id) ? fit({ ...e, x: e.x + by.get(e.id).x, y: e.y + by.get(e.id).y }) : e)) }
}

// The pan and zoom that show all of `elements` in a box of the given size, never larger than life.
export function viewFor(elements, width, height, margin) {
  const b = bounds(elements)
  if (!b) return { x: 0, y: 0, zoom: 1 }
  const zoom = Math.max(0.01, Math.min(1, (width - 2 * margin) / b.w, (height - 2 * margin) / b.h))
  return { zoom, x: (width - b.w * zoom) / 2 - b.x * zoom, y: (height - b.h * zoom) / 2 - b.y * zoom }
}

// The sides two elements face each other with, for a connector made without dragging.
export function facingSides(a, b) {
  const dx = b.x + b.w / 2 - (a.x + a.w / 2)
  const dy = b.y + b.h / 2 - (a.y + a.h / 2)
  if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? { fromSide: 'r', toSide: 'l' } : { fromSide: 'l', toSide: 'r' }
  return dy >= 0 ? { fromSide: 'b', toSide: 't' } : { fromSide: 't', toSide: 'b' }
}

export function createConnector(from, to, sides) {
  return { id: newId(), from: from.id, to: to.id, ...(sides ?? facingSides(from, to)), arrow: 'end', label: '' }
}

// Pictures may only come from this app's own uploads (the server checks the exact address).
const ownPicture = (url) => typeof url === 'string' && (url.startsWith('/api/uploads/') || url.startsWith('https://res.cloudinary.com/'))

// What is copied travels on the clipboard as ordinary HTML (the words, for other programs) with the
// elements in an attribute: that survives both Ctrl+C and the browser's clipboard for menus.
export const COPIED_ATTR = 'data-kafe-board'
const escapeHtml = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
export const copiedText = (picked) =>
  picked.elements
    .map((e) => e.text)
    .filter(Boolean)
    .join('\n')
export const copiedHtml = (picked) => `<div ${COPIED_ATTR}="${escapeHtml(JSON.stringify(picked))}">${escapeHtml(copiedText(picked)).replace(/\n/g, '<br>')}</div>`

// What was copied arrives as text from the clipboard, so it is read as carefully as anything typed in.
// A copy is never locked; a link, comment or alternative text that does not pass is left behind.
export function readCopied(json) {
  let data
  try {
    data = JSON.parse(json)
  } catch {
    return null
  }
  if (!Array.isArray(data?.elements) || !Array.isArray(data.connectors)) return null
  const num = (n) => typeof n === 'number' && Number.isFinite(n)
  const elements = data.elements
    .filter(
      (e) =>
        e &&
        typeof e.id === 'string' &&
        TYPES.includes(e.type) &&
        [e.x, e.y, e.w, e.h].every(num) &&
        typeof e.text === 'string' &&
        e.text.length <= LIMITS.text &&
        COLORS.includes(e.color) &&
        SIZES.includes(e.size) &&
        (e.type !== 'shape' || SHAPES.includes(e.shape)) &&
        (e.type !== 'image' || ownPicture(e.url)),
    )
    .map(({ id, type, x, y, w, h, text, color, size, shape, url, link, comment, alt }) =>
      fit({
        id,
        type,
        x,
        y,
        w,
        h,
        text,
        color,
        size,
        ...(type === 'shape' ? { shape } : {}),
        ...(type === 'image' ? { url } : {}),
        ...(isLink(link) ? { link } : {}),
        ...(words(comment, LIMITS.comment) ? { comment } : {}),
        ...(type === 'image' && words(alt, LIMITS.alt) ? { alt } : {}),
      }),
    )
  const ids = new Set(elements.map((e) => e.id))
  const connectors = data.connectors
    .filter(
      (c) =>
        c &&
        ids.has(c.from) &&
        ids.has(c.to) &&
        c.from !== c.to &&
        SIDES.includes(c.fromSide) &&
        SIDES.includes(c.toSide) &&
        ARROWS.includes(c.arrow) &&
        typeof c.label === 'string' &&
        c.label.length <= LIMITS.label,
    )
    .map(({ from, to, fromSide, toSide, arrow, label }) => ({ id: newId(), from, to, fromSide, toSide, arrow, label }))
  return elements.length ? { elements, connectors } : null
}

const words = (value, max) => typeof value === 'string' && value.length > 0 && value.length <= max

// ---------- Undo history ----------
// `doc` is the last recorded state; `past` and `future` are the states around it.
export const HISTORY = 100

export const history = (doc) => ({ past: [], doc, future: [] })

export function record(h, doc) {
  if (doc === h.doc) return h
  return { past: [...h.past, h.doc].slice(-HISTORY), doc, future: [] }
}

export function undo(h) {
  if (!h.past.length) return h
  return { past: h.past.slice(0, -1), doc: h.past.at(-1), future: [h.doc, ...h.future] }
}

export function redo(h) {
  if (!h.future.length) return h
  return { past: [...h.past, h.doc], doc: h.future[0], future: h.future.slice(1) }
}
