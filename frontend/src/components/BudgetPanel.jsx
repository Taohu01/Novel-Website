import { Wallet } from 'lucide-react'
import { useState } from 'react'
import { budgetSums, DAYS_PER_MONTH, formatMoney, shareOf } from '../lib/money'
import { dropRow, setRow } from '../lib/rows'
import { rowProps, useRowMotion } from '../lib/useRowMotion'
import Figure from './Figure'
import { AddRow, NumberCell, RemoveRow, TextCell } from './MoneyFields'
import SaveStatus from './SaveStatus'

const DEBT_GRID = 'grid grid-cols-[minmax(0,1fr)_7rem_1.75rem] items-center gap-1.5'
// On a phone the month and daily amounts share one column, one above the other, to leave room for the name.
const SPLIT_GRID = 'grid grid-cols-[minmax(0,1fr)_3.25rem_4.75rem_1.75rem] items-center gap-1.5 sm:grid-cols-[minmax(0,1fr)_3.75rem_5.5rem_3.5rem_1.75rem]'
const AMOUNTS = 'flex flex-col text-right sm:contents'

function Field({ label, children }) {
  return (
    <div className="min-w-0">
      <p className="mb-1 text-sm">{label}</p>
      {children}
    </div>
  )
}

function Result({ children, strong }) {
  return (
    <p className={`rounded-md px-2.5 py-1.5 text-right tabular-nums ${strong ? 'bg-mint font-semibold text-ink' : 'bg-ledger-cell/90 text-ink'}`}>
      <Figure>{children}</Figure>
    </p>
  )
}

// How much of the 100% is still free, or how far over it the splits are. Going over shakes once;
// the numbers changing while it stays over do not.
function SplitNotice({ over, animate, children }) {
  const enter = animate ? (over ? 'notice-over' : 'notice-in') : ''
  return <p className={`text-xs ${enter} ${over ? 'rounded-md bg-ledger-cell px-2 py-1 font-medium text-danger' : 'text-ledger-cell/85'}`}>{children}</p>
}

// The month's budget: what comes in, what is taken off first, and how the rest is split.
export default function BudgetPanel({ budget, onChange, status }) {
  const { debt, left, pool, listed, unlisted } = budgetSums(budget)
  const set = (patch) => onChange({ ...budget, ...patch })
  const debts = useRowMotion(budget.debts)
  const splits = useRowMotion(budget.splits)
  // Whether the line under the splits changed kind since the panel opened: only then does it animate.
  const kind = !budget.splits.length ? null : left < 0 ? 'short' : unlisted < 0 ? 'over' : unlisted > 0 ? 'free' : null
  const [notice, setNotice] = useState({ kind, moved: false })
  if (kind !== notice.kind) setNotice({ kind, moved: true })
  const noticeMoved = notice.moved || kind !== notice.kind

  return (
    <section aria-label="Budget" className="ledger-panel p-5 sm:p-6">
      <div className="flex items-center justify-between gap-2">
        <p className="flex items-center gap-2 text-sm font-medium">
          <span className="flex size-7 items-center justify-center rounded-md bg-white/12">
            <Wallet size={15} />
          </span>
          Budget
        </p>
        <span className="rounded-full bg-ledger-cell px-2.5 py-0.5">
          <SaveStatus status={status} />
        </span>
      </div>

      <TextCell
        label="Budget name"
        value={budget.title}
        maxLength={60}
        placeholder="Name this budget"
        onChange={(e) => set({ title: e.target.value })}
        className="mt-5 py-4 text-center text-2xl font-semibold"
      />

      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Field label="Total">
          <NumberCell label="Total" value={budget.total} onChange={(total) => set({ total })} />
        </Field>
        <Field label="Additional">
          <NumberCell label="Additional" value={budget.additional} onChange={(additional) => set({ additional })} />
        </Field>
        <Field label="Housing (−)">
          <NumberCell label="Housing" value={budget.housing} onChange={(housing) => set({ housing })} />
        </Field>
        <Field label="Debt (−)">
          <Result>{formatMoney(debt)}</Result>
        </Field>
        <div className="col-span-2">
          <Field label="Left">
            <Result strong>{formatMoney(left)}</Result>
          </Field>
        </div>
      </div>

      <div data-row-group="" className="mt-5 border-t border-white/15 pt-4">
        <h2 className="text-sm font-medium">Debt</h2>
        {/* Each row carries its own gap above (pt-1.5), so a row that closes takes the gap with it. */}
        <ul className="mt-0.5 empty:mt-2">
          {debts.items.map((item) => {
            const { key, row, index: i } = item
            return (
              <li key={key} {...rowProps(item, debts.finish, 'row-wrap text-sm')}>
                <div className={`${DEBT_GRID} pt-1.5`}>
                  <TextCell
                    label="Debt name"
                    value={row.name}
                    maxLength={60}
                    placeholder="Name"
                    onChange={(e) => set({ debts: setRow(budget.debts, i, { name: e.target.value }) })}
                  />
                  <NumberCell
                    label={`${row.name || 'Debt'} amount`}
                    value={row.amount}
                    onChange={(amount) => set({ debts: setRow(budget.debts, i, { amount }) })}
                  />
                  <RemoveRow
                    label={`Remove ${row.name || 'this debt'}`}
                    onClick={(e) => {
                      debts.drop(i, e)
                      set({ debts: dropRow(budget.debts, i) })
                    }}
                  />
                </div>
              </li>
            )
          })}
        </ul>
        <AddRow count={budget.debts.length} onClick={() => set({ debts: [...budget.debts, { name: '', amount: null }] })}>Add debt</AddRow>
      </div>

      <div data-row-group="" className="mt-4 border-t border-white/15 pt-4 text-sm">
        <div className={`${SPLIT_GRID} text-xs text-ledger-cell/85`}>
          <h2 className="text-sm font-medium text-ledger-cell">Listed</h2>
          <span className="text-right text-sm font-semibold text-ledger-cell tabular-nums">
            <Figure>{`${listed}%`}</Figure>
          </span>
          <span className={AMOUNTS}>
            <span>month</span>
            <span>daily {DAYS_PER_MONTH}</span>
          </span>
        </div>
        <ul className="empty:mt-1.5">
          {splits.items.map((item) => {
            const { key, row, index: i } = item
            const share = shareOf(pool, row.percent)
            return (
              <li key={key} {...rowProps(item, splits.finish, 'row-wrap')}>
                <div className={`${SPLIT_GRID} pt-1.5`}>
                  <TextCell
                    label="Split name"
                    value={row.name}
                    maxLength={60}
                    placeholder="Name"
                    onChange={(e) => set({ splits: setRow(budget.splits, i, { name: e.target.value }) })}
                  />
                  <NumberCell
                    label={`${row.name || 'Split'} percent`}
                    value={row.percent}
                    max={100}
                    onChange={(percent) => set({ splits: setRow(budget.splits, i, { percent }) })}
                  />
                  <span className={AMOUNTS}>
                    <span className="font-medium tabular-nums">
                      <Figure>{formatMoney(share)}</Figure>
                    </span>
                    <span className="text-xs tabular-nums sm:text-sm">
                      <Figure>{formatMoney(Math.round(share / DAYS_PER_MONTH))}</Figure>
                    </span>
                  </span>
                  <RemoveRow
                    label={`Remove ${row.name || 'this split'}`}
                    onClick={(e) => {
                      splits.drop(i, e)
                      set({ splits: dropRow(budget.splits, i) })
                    }}
                  />
                </div>
              </li>
            )
          })}
        </ul>
        <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
          <AddRow count={budget.splits.length} onClick={() => set({ splits: [...budget.splits, { name: '', percent: null }] })}>Add split</AddRow>
          {kind && (
            <SplitNotice key={kind} over={kind !== 'free'} animate={noticeMoved}>
              {kind === 'short' && 'Left is below zero, so there is nothing to split'}
              {kind === 'free' && `${unlisted}% not listed yet · ${formatMoney(shareOf(pool, unlisted))}`}
              {kind === 'over' && `${-unlisted}% over 100 · ${formatMoney(shareOf(pool, -unlisted))} too much`}
            </SplitNotice>
          )}
        </div>
      </div>
    </section>
  )
}
