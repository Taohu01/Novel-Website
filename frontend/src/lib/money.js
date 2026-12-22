// The sums behind the budget and net worth tables on /notes. Nothing here is stored:
// the database keeps only what was typed in.

export const DAYS_PER_MONTH = 30

// Rows per table. Keep in step with MAX_ROWS in backend/src/routes/money.js, which rejects more.
export const MAX_ROWS = 50

// Keep in step with ASSET_GROUPS in backend/src/routes/money.js.
export const ASSET_GROUPS = [
  { value: 'cash', label: 'เงินสด & สภาพคล่อง' },
  { value: 'stocks', label: 'หุ้นและหลักทรัพย์' },
  { value: 'provident', label: 'กองทุนสำรองเลี้ยงชีพ' },
  { value: 'ltf', label: 'กองทุนรวมระยะยาว' },
  { value: 'other', label: 'อื่น ๆ' },
]

const baht = new Intl.NumberFormat('en', { maximumFractionDigits: 2 })
export const formatMoney = (n) => baht.format(n || 0)
export const formatPercent = (share) => `${(share * 100).toFixed(1)}%`

const round = (n, places = 2) => Math.round(n * 10 ** places) / 10 ** places || 0 // "|| 0" also turns -0 into 0

// Rounded, so 0.1 + 0.2 never leaves a stray 0.00000000000000004 behind.
const sum = (rows, key) => round(rows.reduce((total, row) => total + (row[key] || 0), 0))

export function budgetSums({ total, additional, housing, debts, splits }) {
  const debt = sum(debts, 'amount')
  const left = round((total || 0) + (additional || 0) - (housing || 0) - debt)
  const listed = sum(splits, 'percent')
  // A negative "left" cannot be shared out, so there is nothing in the pool then.
  return { debt, left, pool: Math.max(left, 0), listed, unlisted: round(100 - listed) }
}

export const shareOf = (pool, percent) => (pool * (percent || 0)) / 100

export function assetSums(assets) {
  const total = sum(assets, 'amount')
  const cash = sum(
    assets.filter((a) => a.group === 'cash'),
    'amount',
  )
  const share = (n) => (total ? n / total : 0)
  return { total, cash, invested: round(total - cash), share }
}

// ---------- Facts for the "วิเคราะห์" panel ----------
// Every figure the panel shows, and every figure the model is given, comes from here.
// `null` means "cannot be known from what was typed" and is shown as a dash, never as 0.

const ratio = (n, base) => (base > 0 ? round(n / base, 4) : null)

// How many times a month an income row comes in. The frequency cell is free text, so only
// these exact words are understood; anything else is left out of the monthly total and named
// on the panel instead of being guessed. A blank cell shows "รายเดือน" as its hint, so blank = monthly.
const PER_MONTH = [
  [1, ['', 'รายเดือน', 'ทุกเดือน', 'ต่อเดือน', 'เดือนละครั้ง', 'monthly', 'month']],
  [1 / 12, ['รายปี', 'ทุกปี', 'ต่อปี', 'ปีละครั้ง', 'yearly', 'annual', 'annually', 'year']],
  [1 / 3, ['รายไตรมาส', 'ทุกไตรมาส', 'quarterly']],
  [52 / 12, ['รายสัปดาห์', 'ทุกสัปดาห์', 'ทุกอาทิตย์', 'weekly', 'week']],
  [DAYS_PER_MONTH, ['รายวัน', 'ทุกวัน', 'daily', 'day']],
]
export function perMonth(every) {
  const word = (every || '').trim().toLowerCase()
  return PER_MONTH.find(([, words]) => words.includes(word))?.[0] ?? null
}

// What the income rows add up to per month, and the rows whose frequency is not understood.
export function monthlyIncome(income) {
  const filled = income.filter((row) => row.amount)
  const counted = filled.filter((row) => perMonth(row.every) !== null)
  const skipped = filled.filter((row) => perMonth(row.every) === null)
  return { counted, skipped, monthly: round(counted.reduce((all, row) => all + row.amount * perMonth(row.every), 0)) }
}

export function moneyFacts({ budget, assets, income }) {
  const { debt, left, pool, unlisted } = budgetSums(budget)
  const moneyIn = (budget.total || 0) + (budget.additional || 0)
  const housing = budget.housing || 0
  const splits = budget.splits
    .filter((row) => row.percent)
    .map((row) => ({ name: row.name.trim(), percent: row.percent, amount: round(shareOf(pool, row.percent)), saving: row.saving === true }))
  const saving = round(sum(splits.filter((s) => s.saving), 'amount'))
  // Spending = what is taken off first + every split not marked as saving. With nothing marked,
  // every split counts as spending; the panel says so.
  const spending = round(housing + debt + sum(splits.filter((s) => !s.saving), 'amount'))

  const { total, cash, invested } = assetSums(assets)
  const groupLabel = (value) => ASSET_GROUPS.find((g) => g.value === value)?.label ?? ''

  const { counted, skipped, monthly } = monthlyIncome(income)

  return {
    budget: {
      moneyIn: round(moneyIn),
      housing,
      debt: round(debt),
      debts: budget.debts.filter((row) => row.amount).map((row) => ({ name: row.name.trim(), amount: row.amount })),
      left: round(left),
      housingShare: ratio(housing, moneyIn),
      debtShare: ratio(debt, moneyIn),
      unlisted: splits.length ? unlisted : 0,
      unlistedAmount: splits.length && unlisted > 0 ? round(shareOf(pool, unlisted)) : 0,
      splits,
      saving,
      savingShare: ratio(saving, moneyIn),
      spending,
    },
    assets: {
      total: round(total),
      items: assets.filter((row) => row.amount).map((row) => ({ name: row.name.trim(), group: groupLabel(row.group), amount: row.amount })),
      cash: round(cash),
      invested: round(invested),
      cashShare: ratio(cash, total),
      investedShare: ratio(invested, total),
      // Months the cash covers the monthly spending with no income coming in.
      runwayMonths: cash > 0 && spending > 0 ? round(cash / spending, 1) : null,
    },
    income: {
      monthly,
      counted: counted.length,
      items: counted.map((row) => ({ name: row.name.trim(), amount: round(row.amount * perMonth(row.every)) })),
      // True when a row was turned into a monthly amount (a yearly bonus ÷ 12, …).
      converted: counted.some((row) => perMonth(row.every) !== 1),
      skipped: skipped.map((row) => ({ name: row.name.trim(), every: row.every.trim() })),
    },
  }
}

// Which of the three tables have anything in them.
export function factsFilled({ budget, assets, income }) {
  const parts = {
    budget: budget.moneyIn > 0 || budget.housing > 0 || budget.debt > 0,
    assets: assets.total > 0,
    income: income.monthly > 0 || income.skipped.length > 0,
  }
  return { ...parts, any: parts.budget || parts.assets || parts.income }
}
