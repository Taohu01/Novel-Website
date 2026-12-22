// The figures behind the "วิเคราะห์" panel. They are worked out in the browser
// (frontend/src/lib/money.js, plain functions), so they can be tested from here.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { budgetSums, factsFilled, moneyFacts, monthlyIncome, perMonth } from '../../frontend/src/lib/money.js'

const EMPTY = { budget: { title: '', total: null, additional: null, housing: null, debts: [], splits: [] }, assets: [], income: [] }

// Invented figures.
const money = {
  budget: {
    title: 'Test month',
    total: 19000,
    additional: 1000,
    housing: 4500,
    debts: [
      { name: 'Card', amount: 1800 },
      { name: 'Loan', amount: 1000 },
      { name: '', amount: null },
    ],
    splits: [
      { name: 'Food', percent: 60 },
      { name: 'Rainy day', percent: 30, saving: true },
      { name: 'Later', percent: null },
    ],
  },
  assets: [
    { name: 'Bank', group: 'cash', amount: 50000, place: '' },
    { name: 'Fund', group: 'ltf', amount: 8000, place: '' },
    { name: 'Blank', group: 'stocks', amount: null, place: '' },
  ],
  income: [
    { name: 'Work', kind: '', amount: 25000, every: 'รายเดือน', note: '' },
    { name: 'Bonus', kind: '', amount: 12000, every: ' รายปี ', note: '' },
    { name: 'Prize', kind: '', amount: 500, every: 'once', note: '' },
    { name: 'Empty', kind: '', amount: null, every: 'whenever', note: '' },
  ],
}

// No figure may ever be NaN or Infinity, whatever was typed.
function assertFinite(value, path = 'facts') {
  if (typeof value === 'number') assert.ok(Number.isFinite(value), `${path} is ${value}`)
  else if (value && typeof value === 'object') for (const [key, inner] of Object.entries(value)) assertFinite(inner, `${path}.${key}`)
}

test('facts: a filled-in month', () => {
  const facts = moneyFacts(money)
  assert.deepEqual(facts.budget, {
    moneyIn: 20000,
    housing: 4500,
    debt: 2800,
    debts: [
      { name: 'Card', amount: 1800 },
      { name: 'Loan', amount: 1000 },
    ],
    left: 12700,
    housingShare: 0.225,
    debtShare: 0.14,
    unlisted: 10,
    unlistedAmount: 1270,
    splits: [
      { name: 'Food', percent: 60, amount: 7620, saving: false },
      { name: 'Rainy day', percent: 30, amount: 3810, saving: true },
    ],
    saving: 3810,
    savingShare: 0.1905,
    spending: 14920, // 4,500 + 2,800 + 7,620: the split marked as saving is left out
  })
  const items = [
    { name: 'Bank', group: 'เงินสด & สภาพคล่อง', amount: 50000 },
    { name: 'Fund', group: 'กองทุนรวมระยะยาว', amount: 8000 },
  ]
  assert.deepEqual(facts.assets, { total: 58000, items, cash: 50000, invested: 8000, cashShare: 0.8621, investedShare: 0.1379, runwayMonths: 3.4 })
  // 25,000 a month + 12,000 a year; "once" is not guessed at.
  assert.deepEqual(facts.income, { monthly: 26000, counted: 2, items: [{ name: 'Work', amount: 25000 }, { name: 'Bonus', amount: 1000 }], converted: true, skipped: [{ name: 'Prize', every: 'once' }] })
  assert.deepEqual(factsFilled(facts), { budget: true, assets: true, income: true, any: true })
  assertFinite(facts)
})

test('facts: with no split marked as saving, every split counts as spending', () => {
  const unmarked = { ...money, budget: { ...money.budget, splits: money.budget.splits.map(({ name, percent }) => ({ name, percent })) } }
  const { budget, assets } = moneyFacts(unmarked)
  assert.equal(budget.saving, 0)
  assert.equal(budget.spending, 4500 + 2800 + 7620 + 3810)
  assert.equal(assets.runwayMonths, 2.7)
})

test('facts: nothing typed in yet', () => {
  const facts = moneyFacts(EMPTY)
  assert.deepEqual(factsFilled(facts), { budget: false, assets: false, income: false, any: false })
  for (const unknown of [facts.budget.debtShare, facts.budget.housingShare, facts.budget.savingShare, facts.assets.cashShare, facts.assets.investedShare, facts.assets.runwayMonths]) {
    assert.equal(unknown, null, 'unknown, not 0')
  }
  assertFinite(facts)
})

test('facts: no income, and more taken off than comes in', () => {
  const noIncome = moneyFacts({ ...money, budget: { ...money.budget, total: null, additional: null } })
  assert.equal(noIncome.budget.moneyIn, 0)
  assert.equal(noIncome.budget.left, -7300)
  assert.equal(noIncome.budget.debtShare, null, 'no share of nothing')
  assert.deepEqual(noIncome.budget.splits.map((s) => s.amount), [0, 0], 'a negative remainder is not shared out')
  assert.equal(noIncome.budget.spending, 7300)
  assert.equal(noIncome.assets.runwayMonths, 6.8)
  assertFinite(noIncome)

  const short = moneyFacts({ ...money, budget: { ...money.budget, total: 1000, additional: null } })
  assert.equal(short.budget.left, -6300)
  assert.equal(short.budget.debtShare, 2.8)
  assertFinite(short)
})

test('facts: splits over 100%, cash without spending, spending without cash', () => {
  const over = moneyFacts({ ...money, budget: { ...money.budget, splits: [{ name: 'A', percent: 80 }, { name: 'B', percent: 33.3 }] } })
  assert.equal(over.budget.unlisted, -13.3)
  assert.equal(over.budget.unlistedAmount, 0)

  assert.equal(moneyFacts({ ...EMPTY, assets: money.assets }).assets.runwayMonths, null)
  const noCash = moneyFacts({ ...money, assets: [{ name: 'Fund', group: 'ltf', amount: 8000, place: '' }] })
  assert.equal(noCash.assets.runwayMonths, null)
  assert.equal(noCash.assets.cashShare, 0)
  assert.equal(noCash.assets.investedShare, 1)
})

test('facts: income frequency is read from exact words only', () => {
  assert.equal(perMonth(''), 1, 'a blank cell shows "รายเดือน" as its hint')
  assert.equal(perMonth('Monthly'), 1)
  assert.equal(perMonth('รายปี'), 1 / 12)
  assert.equal(perMonth('รายสัปดาห์'), 52 / 12)
  assert.equal(perMonth('รายวัน'), 30)
  assert.equal(perMonth('ปีละ 2 ครั้ง'), null)
  assert.equal(perMonth('ครั้งเดียว'), null)

  const onlyUnknown = moneyFacts({ ...EMPTY, income: [{ name: 'Prize', kind: '', amount: 500, every: 'once', note: '' }] })
  assert.equal(onlyUnknown.income.monthly, 0)
  assert.equal(factsFilled(onlyUnknown).income, true, 'there is something to say about it')
})

test('money sums: no stray decimals, no -0, nothing to share out below zero', () => {
  const sums = budgetSums({ ...EMPTY.budget, total: 0.3, housing: 0.1, debts: [{ name: '', amount: 0.2 }] })
  assert.ok(Object.is(sums.left, 0), 'exactly 0, not -0 or 0.00000000000000004')
  const short = budgetSums({ ...EMPTY.budget, total: 1000, housing: 2000, splits: [{ name: '', percent: 50 }] })
  assert.equal(short.left, -1000)
  assert.equal(short.pool, 0)
})

test('monthly income: yearly rows are divided, unknown frequencies are left out', () => {
  const row = (amount, every) => ({ name: '', kind: '', amount, every, note: '' })
  assert.equal(monthlyIncome([row(120000, 'รายปี')]).monthly, 10000)
  assert.equal(monthlyIncome([row(1000, 'รายเดือน'), row(500, ''), row(900, 'now and then'), row(null, 'รายเดือน')]).monthly, 1500)
})
