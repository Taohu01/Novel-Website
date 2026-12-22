// The board's own logic (frontend/src/lib/board.js, plain functions), tested from here like the money figures.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  add,
  carried,
  copies,
  createElement,
  facingSides,
  fit,
  fits,
  history,
  HISTORY,
  LIMITS,
  move,
  nudge,
  pick,
  pictureSize,
  readCopied,
  record,
  redo,
  remove,
  restack,
  room,
  undo,
} from '../../frontend/src/lib/board.js'

const el = (id, x, y, more = {}) => ({ id, type: 'sticky', x, y, w: 100, h: 100, text: '', color: 'butter', size: 'm', ...more })
const line = (id, from, to) => ({ id, from, to, fromSide: 'r', toSide: 'l', arrow: 'end', label: '' })
const ids = (list) => list.map((e) => e.id)

test('board: a new element is centred, whole-numbered and inside the limits', () => {
  const sticky = createElement('sticky', { x: 100.4, y: 50 })
  assert.deepEqual([sticky.x, sticky.y, sticky.w, sticky.h], [10, -40, 180, 180])
  assert.match(sticky.id, /^[0-9a-f]{16}$/)
  const far = fit(el('a', 1e9, -1e9, { w: 3, h: 1e6 }))
  assert.deepEqual([far.x, far.y, far.w, far.h], [LIMITS.coord, -LIMITS.coord, 40, LIMITS.maxSize])
  const same = el('a', 1, 2)
  assert.equal(fit(same), same, 'an element already in range is not copied')
  assert.deepEqual(pictureSize(1600, 800), { w: 360, h: 180 })
  assert.deepEqual(pictureSize(100, 50), { w: 100, h: 50 }, 'small pictures are not blown up')
})

test('board: undo and redo', () => {
  const [a, b, c] = [{ n: 1 }, { n: 2 }, { n: 3 }]
  let h = history(a)
  assert.equal(record(h, a), h, 'nothing changed, nothing recorded')
  h = record(record(h, b), c)
  assert.deepEqual([h.past, h.doc, h.future], [[a, b], c, []])
  h = undo(h)
  assert.deepEqual([h.past, h.doc, h.future], [[a], b, [c]])
  h = redo(h)
  assert.equal(h.doc, c)
  assert.equal(redo(h), h)
  h = record(undo(undo(h)), { n: 4 })
  assert.deepEqual(h.future, [], 'a new change drops what could be redone')
  assert.equal(undo(undo(h)).doc, a)
  assert.equal(undo(history(a)).doc, a)

  for (let i = 0; i < HISTORY + 50; i++) h = record(h, { n: i })
  assert.equal(h.past.length, HISTORY)
})

test('board: duplicate gives fresh ids and keeps the connectors between the copies', () => {
  const doc = { elements: [el('a', 0, 0), el('b', 200, 0), el('c', 400, 0)], connectors: [line('ab', 'a', 'b'), line('bc', 'b', 'c')] }
  const chosen = pick(doc, new Set(['a', 'b']))
  assert.deepEqual(ids(chosen.connectors), ['ab'])
  const made = copies(chosen.elements, chosen.connectors, 24, 24)
  assert.equal(made.elements.length, 2)
  assert.equal(made.connectors.length, 1)
  assert.ok(made.elements.every((e) => !['a', 'b', 'c'].includes(e.id)))
  assert.deepEqual([made.elements[1].x, made.elements[1].y], [224, 24])
  assert.deepEqual([made.connectors[0].from, made.connectors[0].to], ids(made.elements))
  assert.notEqual(made.connectors[0].id, 'ab')
  const after = add(doc, made.elements, made.connectors)
  assert.equal(new Set([...ids(after.elements), ...ids(after.connectors)]).size, 8, 'no id is used twice')
  assert.equal(doc.elements.length, 3, 'the board it was copied from is untouched')
})

test('board: delete takes attached connectors, restack moves to the ends', () => {
  const doc = { elements: [el('a', 0, 0), el('b', 200, 0), el('c', 400, 0)], connectors: [line('ab', 'a', 'b'), line('bc', 'b', 'c')] }
  assert.deepEqual(ids(remove(doc, new Set(['a'])).connectors), ['bc'])
  assert.deepEqual(ids(remove(doc, new Set(), new Set(['bc'])).connectors), ['ab'])
  assert.deepEqual(ids(remove(doc, new Set(['b'])).connectors), [])
  assert.deepEqual(ids(restack(doc, new Set(['a']), 'front').elements), ['b', 'c', 'a'])
  assert.deepEqual(ids(restack(doc, new Set(['c', 'b']), 'back').elements), ['b', 'c', 'a'])
})

test('board: a frame carries what sits inside it', () => {
  const frame = el('f', 0, 0, { type: 'frame', w: 400, h: 400 })
  const inner = el('g', 50, 50, { type: 'frame', w: 200, h: 200 })
  const elements = [frame, inner, el('in', 100, 100), el('edge', 380, 380), el('out', 600, 0), el('sel', 20, 20)]
  assert.deepEqual([...carried(elements, new Set(['f', 'sel']))].sort(), ['g', 'in'], 'by its middle; a frame inside brings its own')
  assert.deepEqual([...carried(elements, new Set(['in']))], [], 'only frames carry')

  const moved = nudge({ elements, connectors: [] }, new Set(['f']), 10, -5)
  const at = Object.fromEntries(moved.elements.map((e) => [e.id, [e.x, e.y]]))
  assert.deepEqual(at, { f: [10, -5], g: [60, 45], in: [110, 95], edge: [380, 380], out: [600, 0], sel: [30, 15] })

  // While dragging, positions arrive as fractions; what is carried moves by the same whole steps as the frame.
  const dragged = move({ elements, connectors: [] }, new Map([['f', { x: 10.6, y: 0.4 }]]), new Set(['in']))
  assert.deepEqual([dragged.elements[0].x, dragged.elements[2].x, dragged.elements[2].y], [11, 111, 100])
  // Resizing a frame from its top-left moves its corner but carries nothing.
  assert.equal(move({ elements, connectors: [] }, new Map([['f', { x: -50, y: -50 }]])).elements[2].x, 100)
})

test('board: the caps are checked before adding', () => {
  const many = Array.from({ length: LIMITS.elements - 1 }, (_, i) => el('e' + i, i, 0))
  const doc = { elements: many, connectors: [] }
  assert.equal(room(doc).elements, 1)
  assert.equal(fits(doc, [el('x', 0, 0)]), true)
  assert.equal(fits(doc, [el('x', 0, 0), el('y', 0, 0)]), false)
  const wordy = { elements: [el('a', 0, 0, { text: 'x'.repeat(LIMITS.totalText - 10) })], connectors: [] }
  assert.equal(room(wordy).text, 10)
  assert.equal(fits(wordy, [el('x', 0, 0, { text: 'x'.repeat(11) })]), false)
  assert.equal(fits({ elements: [], connectors: Array.from({ length: LIMITS.connectors }, (_, i) => line('c' + i, 'a', 'b')) }, [], [line('n', 'a', 'b')]), false)
})

test('board: connecting two elements picks the sides that face each other', () => {
  assert.deepEqual(facingSides(el('a', 0, 0), el('b', 300, 40)), { fromSide: 'r', toSide: 'l' })
  assert.deepEqual(facingSides(el('a', 0, 0), el('b', -300, 40)), { fromSide: 'l', toSide: 'r' })
  assert.deepEqual(facingSides(el('a', 0, 0), el('b', 40, 300)), { fromSide: 'b', toSide: 't' })
  assert.deepEqual(facingSides(el('a', 0, 0), el('b', 40, -300)), { fromSide: 't', toSide: 'b' })
})

test('board: pasted data is read strictly', () => {
  assert.equal(readCopied('not json'), null)
  assert.equal(readCopied('{"elements":[]}'), null)
  const good = el('a', 0, 0, { text: 'สวัสดี' })
  const read = readCopied(
    JSON.stringify({
      elements: [
        good,
        el('b', 5, 5, { extra: '<script>' }),
        el('bad1', 0, 0, { type: 'iframe' }),
        el('bad2', 0, 0, { color: 'red' }),
        el('bad3', NaN, 0),
        el('bad4', 0, 0, { type: 'image', url: 'javascript:alert(1)' }),
        el('bad5', 0, 0, { type: 'image', url: 'https://example.com/x.png' }),
        el('pic', 0, 0, { type: 'image', url: '/api/uploads/x.png' }),
        null,
      ],
      connectors: [line('ab', 'a', 'b'), line('gone', 'a', 'bad1'), { ...line('odd', 'a', 'b'), arrow: 'fancy' }],
    }),
  )
  assert.deepEqual(ids(read.elements), ['a', 'b', 'pic'])
  assert.equal(read.elements[1].extra, undefined)
  assert.equal(read.connectors.length, 1)
  assert.equal(readCopied(JSON.stringify({ elements: [el('x', 0, 0, { type: 'nope' })], connectors: [] })), null)
})
