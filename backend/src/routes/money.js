import { Router } from 'express'
import { db } from '../lib/db.js'
import { HttpError, oneOf, text } from '../lib/validate.js'

const router = Router()

// Keep in step with ASSET_GROUPS in frontend/src/lib/money.js.
const ASSET_GROUPS = ['cash', 'stocks', 'provident', 'ltf', 'other']
const MAX_ROWS = 50 // keep in step with frontend/src/lib/money.js
const MAX_AMOUNT = 1e12

const EMPTY = {
  budget: { title: '', total: null, additional: null, housing: null, debts: [], splits: [] },
  assets: [],
  income: [],
}

// A number from 0 up, or null for a cell that is still blank.
function amount(value, field, max = MAX_AMOUNT) {
  if (value === null || value === undefined) return null
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > max) {
    throw new HttpError(400, `${field} must be a number from 0 to ${max}.`)
  }
  return value
}

const line = (value, field, max = 60) => text(value, { field, max }) ?? ''

function section(value, field) {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new HttpError(400, `${field} is required.`)
  return value
}

function rows(value, field, parse) {
  if (!Array.isArray(value) || value.length > MAX_ROWS) throw new HttpError(400, `${field} must be a list of at most ${MAX_ROWS} rows.`)
  return value.map((row) => parse(section(row, `${field} row`)))
}

function parseMoney(body) {
  const budget = section(body?.budget, 'Budget')
  return {
    budget: {
      title: line(budget.title, 'Title'),
      total: amount(budget.total, 'Total'),
      additional: amount(budget.additional, 'Additional'),
      housing: amount(budget.housing, 'Housing'),
      debts: rows(budget.debts, 'Debts', (r) => ({ name: line(r.name, 'Name'), amount: amount(r.amount, 'Amount') })),
      splits: rows(budget.splits, 'Splits', (r) => ({
        name: line(r.name, 'Name'),
        percent: amount(r.percent, 'Percent', 100),
        // Marked on the analysis panel: this share is put aside, not spent. Only stored when set.
        ...(r.saving === true ? { saving: true } : {}),
      })),
    },
    assets: rows(body.assets, 'Assets', (r) => ({
      name: line(r.name, 'Name'),
      group: oneOf(r.group ?? 'other', ASSET_GROUPS, 'Group'),
      amount: amount(r.amount, 'Amount'),
      place: line(r.place, 'Place', 120),
    })),
    income: rows(body.income, 'Income', (r) => ({
      name: line(r.name, 'Name'),
      kind: line(r.kind, 'Kind'),
      amount: amount(r.amount, 'Amount'),
      every: line(r.every, 'Frequency'),
      note: line(r.note, 'Note', 120),
    })),
  }
}

const publicMoney = ({ budget, assets, income }) => ({ budget, assets, income })
const mine = (req) => db.find('money', (m) => m.userId === req.user.id)

// The user's budget and net worth tables: one document, saved as a whole.
router.get('/money', (req, res) => res.json(publicMoney(mine(req) ?? EMPTY)))

router.put('/money', (req, res) => {
  const fields = parseMoney(req.body)
  const existing = mine(req)
  const saved = existing ? db.update('money', existing.id, fields) : db.insert('money', { userId: req.user.id, ...fields })
  res.json(publicMoney(saved))
})

export default router
