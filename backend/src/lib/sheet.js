// A character sheet: the playful, at-a-glance side of a character.
//   alias, age, kind    short header lines
//   emblemUrl           a small round symbol
//   keepsakes           framed pictures with a caption (a treasured item, a companion…)
//   wheels              radar wheels; each axis is filled 0–4 rings from the centre
//   scales              five dots between two words; value 0–5, 0 = not set
// Every heading is the writer's to rename, so the defaults below are only a start.
import { randomUUID } from 'node:crypto'
import { HttpError, oneOf, text } from './validate.js'

export const RINGS = 4
export const DOTS = 5
export const SCALE_GROUPS = ['traits', 'bonds']

const DEFAULT_KEEPSAKES = ['Treasured item', 'Companion']
const DEFAULT_WHEELS = [
  ['Strengths', ['Body', 'Mind', 'Heart', 'Will', 'Charm', 'Luck']],
  ['Skills', ['Combat', 'Magic', 'Craft', 'Stealth', 'Lore', 'Speech']],
]
const DEFAULT_SCALES = {
  traits: [
    ['Shy', 'Bold'],
    ['Cautious', 'Reckless'],
    ['Honest', 'Deceitful'],
    ['Cynic', 'Dreamer'],
    ['Selfish', 'Selfless'],
    ['Calm', 'Hot-headed'],
  ],
  bonds: [
    ['Feared', 'Loved'],
    ['Loner', 'Popular'],
    ['Lawless', 'Lawful'],
    ['Villain', 'Hero'],
  ],
}

export function defaultSheet() {
  return {
    alias: '',
    age: '',
    kind: '',
    emblemUrl: '',
    keepsakes: DEFAULT_KEEPSAKES.map((title) => ({ id: randomUUID(), title, caption: '', imageUrl: '' })),
    wheels: DEFAULT_WHEELS.map(([title, axes]) => ({
      id: randomUUID(),
      title,
      axes: axes.map((label) => ({ label, value: 0 })),
    })),
    scales: SCALE_GROUPS.flatMap((group) =>
      DEFAULT_SCALES[group].map(([left, right]) => ({ id: randomUUID(), group, left, right, value: 0 })),
    ),
  }
}

// Characters made before sheets existed get the default layout when read.
export const withSheet = (character) => (character.sheet ? character : { ...character, sheet: defaultSheet() })

const id = (value) => (typeof value === 'string' && value ? value.slice(0, 64) : randomUUID())
const line = (value, field, max) => text(value ?? '', { field, max }) ?? ''

function list(value, field, { min = 0, max }) {
  if (!Array.isArray(value) || value.length < min || value.length > max) {
    throw new HttpError(400, `${field} must be a list of ${min}–${max} items.`)
  }
  return value
}

function step(value, field, max) {
  if (!Number.isInteger(value) || value < 0 || value > max) throw new HttpError(400, `${field} must be a whole number from 0 to ${max}.`)
  return value
}

export function parseSheet(value) {
  if (value === undefined) return undefined
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new HttpError(400, 'sheet must be an object.')
  return {
    alias: line(value.alias, 'Also known as', 120),
    age: line(value.age, 'Age', 40),
    kind: line(value.kind, 'Kind', 120),
    emblemUrl: line(value.emblemUrl, 'Emblem', 2000),
    keepsakes: list(value.keepsakes, 'keepsakes', { max: 6 }).map((k) => ({
      id: id(k?.id),
      title: line(k?.title, 'Keepsake title', 60),
      caption: line(k?.caption, 'Keepsake caption', 200),
      imageUrl: line(k?.imageUrl, 'Keepsake image', 2000),
    })),
    wheels: list(value.wheels, 'wheels', { max: 4 }).map((w) => ({
      id: id(w?.id),
      title: line(w?.title, 'Wheel title', 60),
      axes: list(w?.axes, 'wheel axes', { min: 3, max: 12 }).map((a) => ({
        label: line(a?.label, 'Wheel label', 40),
        value: step(a?.value, 'Wheel value', RINGS),
      })),
    })),
    scales: list(value.scales, 'scales', { max: 30 }).map((s) => ({
      id: id(s?.id),
      group: oneOf(s?.group, SCALE_GROUPS, 'scale group'),
      left: line(s?.left, 'Scale word', 40),
      right: line(s?.right, 'Scale word', 40),
      value: step(s?.value, 'Scale value', DOTS),
    })),
  }
}
