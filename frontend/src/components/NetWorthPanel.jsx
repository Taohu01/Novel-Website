import { Banknote, Droplets, Gem, TrendingUp, Wallet } from 'lucide-react'
import { ASSET_GROUPS, assetSums, formatMoney, formatPercent, monthlyIncome } from '../lib/money'
import { dropRow, setRow } from '../lib/rows'
import { rowProps, useRowMotion } from '../lib/useRowMotion'
import Figure from './Figure'
import { AddRow, NumberCell, RemoveRow, TextCell } from './MoneyFields'
import SaveStatus from './SaveStatus'

const TH = 'bg-ledger-deep px-2.5 py-2 text-left font-medium first:rounded-l-md'
const TOTAL = 'bg-mint/90 px-2.5 py-2 font-semibold text-ink first:rounded-l-md'

// The gap above a row lives inside its cells, so a row that closes (useRowMotion) leaves nothing behind.
function Cell({ children }) {
  return (
    <div className="row-wrap">
      <div className="pt-1">{children}</div>
    </div>
  )
}
const SPACER = (
  <tr aria-hidden="true">
    <td colSpan={6} className="h-1 p-0" />
  </tr>
)
const TABLE = 'my-1 w-full min-w-[41rem] table-fixed border-separate border-spacing-0 text-sm'

// Each table shows the save status by its own heading: the one on the budget is out of sight down here.
function Heading({ icon: Icon, status, children }) {
  return (
    <div className="flex flex-wrap items-start justify-end gap-x-4 gap-y-2">
      <h2 className="flex min-w-0 flex-1 basis-72 items-start gap-2 text-2xl font-semibold">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-white/12">
          <Icon size={15} />
        </span>
        {children}
      </h2>
      <span className="rounded-full bg-ledger-cell px-2.5 py-0.5">
        <SaveStatus status={status} silent />
      </span>
    </div>
  )
}

function Card({ icon: Icon, title, amount, children, strong }) {
  return (
    <div className={`rounded-xl p-4 text-center text-ink ${strong ? 'bg-ledger-cell' : 'bg-accent-soft'}`}>
      <p className="flex items-center justify-center gap-1.5 text-sm font-medium text-accent">
        <Icon size={15} /> {title}
      </p>
      <p className="mt-1 text-2xl font-semibold tabular-nums">
        <Figure>{`฿${formatMoney(amount)}`}</Figure>
      </p>
      <p className="mt-0.5 text-xs text-muted">{children}</p>
    </div>
  )
}

// Everything owned, grouped into cash and investments, plus where income comes from.
export default function NetWorthPanel({ assets, income, onChange, status }) {
  const { total, cash, invested, share } = assetSums(assets)
  const { monthly, skipped } = monthlyIncome(income)
  const setAsset = (i, patch) => onChange({ assets: setRow(assets, i, patch) })
  const setIncome = (i, patch) => onChange({ income: setRow(income, i, patch) })
  const assetRows = useRowMotion(assets)
  const incomeRows = useRowMotion(income)

  return (
    <section lang="th" aria-label="Net worth" className="ledger-panel p-5 sm:p-6">
      <Heading icon={Gem} status={status}>แดชบอร์ดภาพรวมทรัพย์สิน (Personal Net Worth Dashboard)</Heading>
      <p className="mt-2 text-sm text-ledger-cell/85">สถานะการเงินส่วนบุคคล • บัญชีเงินสด เงินลงทุน และเงินชดเชยว่างงาน</p>

      <div className="mt-4 grid gap-5 xl:grid-cols-[minmax(0,1fr)_14rem]">
        <div data-row-group="" className="min-w-0">
          <div className="scroll-cue overflow-x-auto pb-1">
            <table className={TABLE}>
              <colgroup>
                <col className="w-[20%]" />
                <col className="w-[24%]" />
                <col className="w-[16%]" />
                <col className="w-[11%]" />
                <col />
                <col className="w-9" />
              </colgroup>
              <thead>
                <tr>
                  <th className={TH}>รายการสินทรัพย์</th>
                  <th className={TH}>หมวดหมู่สินทรัพย์</th>
                  <th className={`${TH} text-right`}>มูลค่า (THB)</th>
                  <th className={`${TH} text-right`}>สัดส่วน</th>
                  <th className={`${TH} rounded-r-md`}>สถาบัน / ผู้ให้บริการ</th>
                  <td />
                </tr>
              </thead>
              <tbody>
                {assetRows.items.map((item) => {
                  const { key, row, index: i } = item
                  return (
                    <tr key={key} {...rowProps(item, assetRows.finish)}>
                      <td className="pr-1.5">
                        <Cell>
                          <TextCell
                            label="รายการสินทรัพย์"
                            value={row.name}
                            maxLength={60}
                            placeholder="ชื่อ"
                            onChange={(e) => setAsset(i, { name: e.target.value })}
                          />
                        </Cell>
                      </td>
                      <td className="pr-1.5">
                        <Cell>
                          <select
                            aria-label={`หมวดหมู่ของ ${row.name || 'รายการนี้'}`}
                            value={row.group}
                            onChange={(e) => setAsset(i, { group: e.target.value })}
                            className="w-full rounded-md bg-ledger-cell px-2 py-1.5 text-ink outline-none focus:ring-2 focus:ring-mint"
                          >
                            {ASSET_GROUPS.map((g) => (
                              <option key={g.value} value={g.value}>
                                {g.label}
                              </option>
                            ))}
                          </select>
                        </Cell>
                      </td>
                      <td>
                        <Cell>
                          <NumberCell label={`มูลค่าของ ${row.name || 'รายการนี้'}`} value={row.amount} onChange={(amount) => setAsset(i, { amount })} />
                        </Cell>
                      </td>
                      <td className="px-2.5 text-right tabular-nums">
                        <Cell>
                          <Figure>{formatPercent(share(row.amount || 0))}</Figure>
                        </Cell>
                      </td>
                      <td>
                        <Cell>
                          <TextCell
                            label="สถาบัน / ผู้ให้บริการ"
                            value={row.place}
                            maxLength={120}
                            placeholder="ธนาคาร / แอป"
                            onChange={(e) => setAsset(i, { place: e.target.value })}
                          />
                        </Cell>
                      </td>
                      <td className="pl-1">
                        <Cell>
                          <RemoveRow
                            label={`ลบ ${row.name || 'รายการนี้'}`}
                            onClick={(e) => {
                              assetRows.drop(i, e)
                              onChange({ assets: dropRow(assets, i) })
                            }}
                          />
                        </Cell>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
              <tfoot>
                {SPACER}
                <tr>
                  <td colSpan={2} className={TOTAL}>
                    รวมสินทรัพย์ทั้งหมด
                  </td>
                  <td className={`${TOTAL} text-right whitespace-nowrap tabular-nums`}>
                    <Figure>{`฿${formatMoney(total)}`}</Figure>
                  </td>
                  <td className={`${TOTAL} text-right whitespace-nowrap tabular-nums`}>
                    <Figure>{formatPercent(share(total))}</Figure>
                  </td>
                  <td className={`${TOTAL} rounded-r-md`}>{assets.length} รายการ</td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
          <AddRow count={assets.length} onClick={() => onChange({ assets: [...assets, { name: '', group: 'cash', amount: null, place: '' }] })}>เพิ่มสินทรัพย์</AddRow>
        </div>

        <div className="grid content-start gap-3 sm:grid-cols-3 xl:grid-cols-1">
          <Card icon={Wallet} title="Total Net Worth" amount={total} strong>
            สินทรัพย์และเงินออมทั้งหมด
          </Card>
          <Card icon={Droplets} title="เงินสด & สภาพคล่อง" amount={cash}>
            สัดส่วน {formatPercent(share(cash))} ของพอร์ต
          </Card>
          <Card icon={TrendingUp} title="พอร์ตการลงทุน" amount={invested}>
            สัดส่วน {formatPercent(share(invested))} ของพอร์ต
          </Card>
        </div>
      </div>

      <div data-row-group="" className="mt-6 border-t border-white/15 pt-5">
        <Heading icon={Banknote} status={status}>ข้อมูลรายได้และสิทธิประโยชน์ (Income & Benefits)</Heading>
        <div className="mt-3 scroll-cue overflow-x-auto pb-1">
          <table className={TABLE}>
            <colgroup>
              <col className="w-[24%]" />
              <col className="w-[24%]" />
              <col className="w-[16%]" />
              <col className="w-[13%]" />
              <col />
              <col className="w-9" />
            </colgroup>
            <thead>
              <tr>
                <th className={TH}>แหล่งรายได้</th>
                <th className={TH}>ประเภทรายได้</th>
                <th className={`${TH} text-right`}>จำนวนเงิน (THB)</th>
                <th className={TH}>ความถี่</th>
                <th className={`${TH} rounded-r-md`}>สถานะ / หมายเหตุ</th>
                <td />
              </tr>
            </thead>
            <tbody>
              {incomeRows.items.map((item) => {
                const { key, row, index: i } = item
                return (
                  <tr key={key} {...rowProps(item, incomeRows.finish)}>
                    <td className="pr-1.5">
                      <Cell>
                        <TextCell label="แหล่งรายได้" value={row.name} maxLength={60} placeholder="ชื่อ" onChange={(e) => setIncome(i, { name: e.target.value })} />
                      </Cell>
                    </td>
                    <td className="pr-1.5">
                      <Cell>
                        <TextCell
                          label="ประเภทรายได้"
                          value={row.kind}
                          maxLength={60}
                          placeholder="ประเภท"
                          onChange={(e) => setIncome(i, { kind: e.target.value })}
                        />
                      </Cell>
                    </td>
                    <td className="pr-1.5">
                      <Cell>
                        <NumberCell label={`จำนวนเงินของ ${row.name || 'รายการนี้'}`} value={row.amount} onChange={(amount) => setIncome(i, { amount })} />
                      </Cell>
                    </td>
                    <td className="pr-1.5">
                      <Cell>
                        <TextCell
                          label="ความถี่"
                          value={row.every}
                          maxLength={60}
                          placeholder="รายเดือน"
                          onChange={(e) => setIncome(i, { every: e.target.value })}
                        />
                      </Cell>
                    </td>
                    <td>
                      <Cell>
                        <TextCell label="สถานะ / หมายเหตุ" value={row.note} maxLength={120} onChange={(e) => setIncome(i, { note: e.target.value })} />
                      </Cell>
                    </td>
                    <td className="pl-1">
                      <Cell>
                        <RemoveRow
                          label={`ลบ ${row.name || 'รายการนี้'}`}
                          onClick={(e) => {
                            incomeRows.drop(i, e)
                            onChange({ income: dropRow(income, i) })
                          }}
                        />
                      </Cell>
                    </td>
                  </tr>
                )
              })}
            </tbody>
            <tfoot>
              {SPACER}
              <tr>
                <td colSpan={2} className={TOTAL}>
                  รวมรายได้ต่อเดือน
                </td>
                <td className={`${TOTAL} text-right whitespace-nowrap tabular-nums`}>
                  <Figure>{`฿${formatMoney(monthly)}`}</Figure>
                </td>
                <td className={TOTAL}>-</td>
                <td className={`${TOTAL} rounded-r-md`}>
                  {income.length} รายการ
                  {skipped.length > 0 && <span className="font-normal"> · ไม่นับ {skipped.length} (ไม่รู้ความถี่)</span>}
                </td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
        <AddRow count={income.length} onClick={() => onChange({ income: [...income, { name: '', kind: '', amount: null, every: 'รายเดือน', note: '' }] })}>เพิ่มรายได้</AddRow>
      </div>
    </section>
  )
}
