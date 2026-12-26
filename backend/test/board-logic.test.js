// The board's own logic (frontend/src/lib/board.js, plain functions), tested from here like the money figures.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  add,
  align,
  applyStyle,
  carried,
  copiedHtml,
  copies,
  createElement,
  facingSides,
  fit,
  fits,
  frameAround,
  history,
  HISTORY,
  isLink,
  LIMITS,
  mark,
  move,
  nudge,
  pick,
  pictureSize,
  readCopied,
  readLink,
  record,
  patchElements,
  redo,
  remove,
  restack,
  room,
  styleOf,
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

test('board: layers step one at a time, frames among frames', () => {
  const doc = { elements: [el('f', 0, 0, { type: 'frame' }), el('a', 0, 0), el('g', 0, 0, { type: 'frame' }), el('b', 0, 0), el('c', 0, 0)], connectors: [] }
  const order = (d) => ids(d.elements).join('')
  assert.equal(order(restack(doc, new Set(['a']), 'forward')), 'fgbac', 'past the next element that is not a frame')
  assert.equal(order(restack(doc, new Set(['c']), 'backward')), 'fagcb')
  assert.equal(order(restack(doc, new Set(['f']), 'forward')), 'agfbc', 'a frame steps past the next frame')
  assert.equal(order(restack(doc, new Set(['a', 'b']), 'forward')), 'fgcab', 'several keep their order')
  assert.equal(order(restack(doc, new Set(['b', 'c']), 'forward')), 'fagbc', 'already at the front')
  assert.equal(order(restack(doc, new Set(['a']), 'backward')), 'fagbc', 'already at the back')
  assert.equal(order(restack(restack(doc, new Set(['a']), 'forward'), new Set(['a']), 'backward')), 'fgabc')
  assert.equal(doc.elements[1].id, 'a', 'the board itself is untouched')
})

test('board: align within a frame, to each other, and distribute', () => {
  const frame = el('f', 100, 100, { type: 'frame', w: 400, h: 300 })
  const doc = { elements: [frame, el('in', 150, 150), el('out', 900, 0), el('far', 1300, 60, { w: 50, h: 40 })], connectors: [] }
  const at = (d, id) => (({ x, y }) => [x, y])(d.elements.find((e) => e.id === id))
  assert.equal(frameAround(doc.elements, doc.elements[1]).id, 'f')
  assert.equal(frameAround(doc.elements, doc.elements[2]), null)
  assert.equal(frameAround(doc.elements, frame), null, 'a frame is not inside itself')
  assert.deepEqual(at(align(doc, new Set(['in']), 'left'), 'in'), [100, 150])
  assert.deepEqual(at(align(doc, new Set(['in']), 'centre'), 'in'), [250, 150])
  assert.deepEqual(at(align(doc, new Set(['in']), 'right'), 'in'), [400, 150])
  assert.deepEqual(at(align(doc, new Set(['in']), 'top'), 'in'), [150, 100])
  assert.deepEqual(at(align(doc, new Set(['in']), 'middle'), 'in'), [150, 200])
  assert.deepEqual(at(align(doc, new Set(['in']), 'bottom'), 'in'), [150, 300])
  assert.equal(align(doc, new Set(['out']), 'left'), doc, 'no frame around it: nothing happens')

  // Several: the box around them. The frame takes what sits in it by the same distance.
  const several = new Set(['f', 'out', 'far'])
  const left = align(doc, several, 'left')
  assert.deepEqual([at(left, 'f'), at(left, 'out'), at(left, 'far'), at(left, 'in')], [[100, 100], [100, 0], [100, 60], [150, 150]])
  const right = align(doc, several, 'right')
  assert.deepEqual([at(right, 'f'), at(right, 'out'), at(right, 'far'), at(right, 'in')], [[950, 100], [1250, 0], [1300, 60], [1000, 150]])
  assert.deepEqual(at(align(doc, new Set(['out', 'far']), 'middle'), 'far'), [1300, 30])
  assert.deepEqual(at(align(doc, new Set(['out', 'far']), 'bottom'), 'far'), [1300, 60])
  // One that is selected with its frame goes where it is sent, not where the frame carries it.
  assert.deepEqual(at(align(doc, new Set(['f', 'in', 'out']), 'top'), 'in'), [150, 0])

  // Distribute: the outer two stay, the gaps between become equal.
  const row = { elements: [el('a', 0, 0), el('b', 110, 0, { w: 60 }), el('c', 400, 0)], connectors: [] }
  assert.deepEqual(ids(align(row, new Set(['a', 'b', 'c']), 'across').elements.filter((e) => e.x === 220)), ['b'])
  const column = { elements: [el('a', 0, 0), el('b', 0, 90), el('c', 0, 500), el('d', 0, 300)], connectors: [] }
  assert.deepEqual(align(column, new Set(['a', 'b', 'c', 'd']), 'down').elements.map((e) => e.y), [0, 167, 500, 333])
  assert.equal(align(row, new Set(['a', 'b']), 'across'), row, 'two have nothing between them')
  assert.equal(align(left, several, 'left'), left, 'already there: the same board comes back')
})

test('board: a locked element stays as and where it is', () => {
  const frame = el('f', 0, 0, { type: 'frame', w: 400, h: 400 })
  const doc = { elements: [frame, el('lock', 100, 100, { locked: true }), el('free', 200, 200)], connectors: [line('l', 'lock', 'free')] }
  const all = new Set(['f', 'lock', 'free'])
  const at = (d, id) => (({ x, y }) => [x, y])(d.elements.find((e) => e.id === id))
  const same = (d) => d.elements.find((e) => e.id === 'lock') === doc.elements[1]

  const nudged = nudge(doc, all, 5, 5)
  assert.deepEqual([at(nudged, 'f'), at(nudged, 'lock'), at(nudged, 'free')], [[5, 5], [100, 100], [205, 205]])
  assert.deepEqual([...carried(doc.elements, new Set(['f']))], ['free'], 'a frame does not carry it')
  assert.ok(same(move(doc, new Map([['lock', { x: 0, y: 0 }]]))), 'dragging')
  assert.ok(same(patchElements(doc, all, { color: 'rose', text: 'x', w: 300 })), 'restyling, writing, resizing')
  assert.ok(same(applyStyle(doc, all, { color: 'rose', size: 'l' })))
  assert.ok(same(align(doc, all, 'left')))
  assert.deepEqual(at(align(doc, all, 'right'), 'lock'), [100, 100])
  assert.deepEqual(ids(restack(doc, new Set(['lock']), 'front').elements), ['f', 'lock', 'free'])
  assert.deepEqual(ids(restack(doc, new Set(['lock']), 'forward').elements), ['f', 'lock', 'free'])
  assert.deepEqual(ids(restack(doc, new Set(['lock', 'f']), 'front').elements), ['lock', 'free', 'f'])

  const removed = remove(doc, all)
  assert.deepEqual(ids(removed.elements), ['lock'], 'delete keeps it')
  assert.deepEqual(removed.connectors, [], 'a connector to something removed still goes')
  assert.deepEqual(ids(remove(doc, new Set(['lock'])).connectors), ['l'])
  assert.deepEqual(ids(remove(doc, new Set(), new Set(['l'])).connectors), [], 'its connectors can be deleted')

  // A locked frame neither moves nor carries.
  const held = { elements: [{ ...frame, locked: true }, el('in', 100, 100)], connectors: [] }
  assert.equal(at(nudge(held, new Set(['f']), 9, 9), 'in')[0], 100)

  // It can be copied, commented on and unlocked; a copy is not locked.
  const copy = copies([doc.elements[1]], []).elements[0]
  assert.equal('locked' in copy, false)
  assert.equal(readCopied(JSON.stringify({ elements: [doc.elements[1]], connectors: [] })).elements[0].locked, undefined)
  assert.equal(mark(doc, all, 'comment', 'why').elements[1].comment, 'why')
  assert.equal(mark(doc, all, 'link', 'https://example.com/').elements[1].link, undefined, 'no new link while locked')
  const open = mark(doc, all, 'locked', false)
  assert.equal(open.elements.some((e) => 'locked' in e), false)
  assert.equal(at(nudge(open, all, 5, 5), 'lock')[0], 105)
})

test('board: lock, link, comment and alternative text are kept only while they hold something', () => {
  const doc = { elements: [el('a', 0, 0), el('p', 0, 0, { type: 'image', url: '/api/uploads/x.png' })], connectors: [] }
  const both = new Set(['a', 'p'])
  const keys = (d, i) => Object.keys(d.elements[i]).join()
  let d = mark(doc, both, 'locked', true)
  assert.deepEqual([d.elements[0].locked, d.elements[1].locked], [true, true])
  assert.equal(mark(d, both, 'locked', true), d, 'nothing changes: the same board')
  assert.equal(mark(doc, both, 'locked', false), doc)
  d = mark(d, both, 'locked', false)
  assert.equal(keys(d, 0), keys(doc, 0), 'cleared means gone, not false')
  d = mark(mark(doc, both, 'alt', 'แมว'), new Set(['a']), 'comment', 'note <b>')
  assert.deepEqual([d.elements[0].alt, d.elements[1].alt, d.elements[0].comment], [undefined, 'แมว', 'note <b>'], 'alternative text is for pictures')
  assert.equal(keys(mark(d, both, 'comment', ''), 0), keys(doc, 0))
  assert.equal(mark(doc, new Set(['nope']), 'comment', 'x'), doc)

  // A comment and alternative text count towards the board's text.
  const wordy = { elements: [el('a', 0, 0, { text: 'x'.repeat(LIMITS.totalText - 10), comment: 'four' })], connectors: [] }
  assert.equal(room(wordy).text, 6)
  assert.equal(fits(wordy, [el('x', 0, 0, { comment: 'x'.repeat(7) })]), false)
  assert.equal(fits(wordy, [el('x', 0, 0, { type: 'image', alt: 'x'.repeat(6) })]), true)
})

test('board: a link can only be an http or https address', () => {
  assert.equal(readLink(''), '')
  assert.equal(readLink('   '), '')
  assert.equal(readLink('example.com'), 'https://example.com/')
  assert.equal(readLink('  example.com/a b?q=ไทย#x '), 'https://example.com/a%20b?q=%E0%B9%84%E0%B8%97%E0%B8%A2#x')
  assert.equal(readLink('http://example.com'), 'http://example.com/')
  assert.equal(readLink('HTTPS://Example.com/Path'), 'https://example.com/Path')
  assert.equal(readLink('localhost:5173/notes'), 'https://localhost:5173/notes')
  assert.equal(readLink('example.com:8080'), 'https://example.com:8080/')
  assert.equal(readLink('http://nas/'), 'http://nas/')
  for (const bad of [
    'javascript:alert(1)',
    'JAVASCRIPT:alert(1)',
    ' javascript:alert(1)',
    'java\tscript:alert(1)',
    'javascript:1',
    'javascript://example.com/%0aalert(1)',
    'data:text/html,<script>alert(1)</script>',
    'vbscript:msgbox(1)',
    'file:///etc/passwd',
    'mailto:someone@example.com',
    'ftp://example.com',
    'blob:https://example.com/x',
    'https://user:pw@example.com',
    'someone@example.com',
    'not a link',
    'word',
    'https://',
    'https://example.com/' + 'a'.repeat(LIMITS.link),
  ]) {
    assert.equal(readLink(bad), null, bad)
  }
  for (const bad of ['javascript:alert(1)', ' https://example.com', 'example.com', '//example.com', 'data:x', 'https://', 'https://u:p@example.com/', 5, null, undefined, 'https://example.com/' + 'a'.repeat(LIMITS.link)]) {
    assert.equal(isLink(bad), false, String(bad))
  }
  assert.equal(isLink('https://example.com/a?b#c'), true)
  assert.equal(isLink('HTTP://example.com'), true)
})

test('board: copy style takes what the element has and gives what the other can take', () => {
  const sticky = el('a', 0, 0, { color: 'rose', size: 'l' })
  const text = el('t', 0, 0, { type: 'text', color: 'paper', size: 's' })
  const frame = el('f', 0, 0, { type: 'frame', color: 'sand' })
  const picture = el('p', 0, 0, { type: 'image', url: '/api/uploads/x.png', color: 'paper' })
  assert.deepEqual(styleOf(sticky), { color: 'rose', size: 'l' })
  assert.deepEqual(styleOf(text), { size: 's' })
  assert.deepEqual(styleOf(frame), { color: 'sand' })
  assert.deepEqual(styleOf(picture), {})
  const doc = { elements: [sticky, text, frame, picture, el('b', 0, 0)], connectors: [] }
  const all = new Set(ids(doc.elements))
  const look = (d) => d.elements.map((e) => e.color + e.size).join()
  assert.equal(look(applyStyle(doc, all, styleOf(sticky))), 'rosel,paperl,rosem,paperm,rosel')
  assert.equal(look(applyStyle(doc, all, styleOf(text))), 'roses,papers,sandm,paperm,butters')
  assert.equal(applyStyle(doc, all, {}), doc)
  assert.equal(applyStyle(doc, new Set(['a']), styleOf(sticky)), doc, 'nothing changes: the same board')
  assert.equal(applyStyle(doc, new Set(['b']), styleOf(sticky)).elements[0], sticky, 'others are untouched')
})

test('board: what is copied travels inside HTML, and extras are read strictly', () => {
  const picked = { elements: [el('a', 0, 0, { text: 'one "two" <b>&amp;\nสาม', comment: 'c', link: 'https://example.com/?a=1&b="2"' })], connectors: [] }
  const html = copiedHtml(picked)
  assert.match(html, /^<div data-kafe-board="[^"<>]*">one &quot;two&quot; &lt;b&gt;&amp;amp;<br>สาม<\/div>$/)
  const unescape = (s) => s.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
  assert.deepEqual(readCopied(unescape(html.match(/data-kafe-board="([^"]*)"/)[1])).elements, picked.elements)

  const read = readCopied(
    JSON.stringify({
      elements: [
        el('a', 0, 0, { link: 'javascript:alert(1)', comment: 'x'.repeat(LIMITS.comment + 1), alt: 'not a picture', locked: true }),
        el('b', 0, 0, { link: 'https://example.com/', comment: 'kept', locked: 'yes' }),
        el('p', 0, 0, { type: 'image', url: '/api/uploads/x.png', alt: 'kept too', link: 'data:text/html,x', comment: 5 }),
        el('q', 0, 0, { type: 'image', url: '/api/uploads/x.png', alt: 'x'.repeat(LIMITS.alt + 1) }),
      ],
      connectors: [],
    }),
  )
  const keys = 'id,type,x,y,w,h,text,color,size'
  assert.deepEqual(
    read.elements.map((e) => Object.keys(e).join()),
    [keys, keys + ',link,comment', keys + ',url,alt', keys + ',url'],
  )
})
