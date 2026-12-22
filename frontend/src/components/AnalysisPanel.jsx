import { ArrowUp, ArrowUpRight, Check, CircleAlert, Copy, History, Lightbulb, RefreshCw, RotateCw, Square, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import '../analysis.css'
import { parseAnswer, streamAnswer, words } from '../lib/analysis'
import { api } from '../lib/api'
import { factsFilled, formatMoney, formatPercent, moneyFacts } from '../lib/money'
import { setRow } from '../lib/rows'

const MODEL_KEY = 'analysis_model'
const SOFT = 'text-ledger-cell/70'

// ---------- The figures ----------

const FLOW = [
  ['housing', 'ที่อยู่'],
  ['debt', 'หนี้'],
  ['spend', 'ใช้จ่าย'],
  ['saving', 'ออม / ลงทุน'],
  ['free', 'ยังไม่ได้แบ่ง'],
]

// Subtracting can leave a stray 0.0000000001, which would show up as an empty row.
const cents = (n) => Math.round(n * 100) / 100

// One bar for the month's money: what is taken off first, what is spent, what is kept.
function Flow({ budget }) {
  const amounts = {
    housing: budget.housing,
    debt: budget.debt,
    spend: cents(budget.spending - budget.housing - budget.debt),
    saving: budget.saving,
    free: budget.left < 0 ? 0 : Math.max(cents(budget.moneyIn - budget.spending - budget.saving), 0),
  }
  const parts = FLOW.filter(([key]) => amounts[key] > 0)

  return (
    <div>
      <div className="flex items-baseline justify-between gap-4">
        <h3 className="text-sm font-semibold">เงินเข้าเดือนนี้ไปไหน</h3>
        <p className="text-base font-semibold tabular-nums">฿{formatMoney(budget.moneyIn)}</p>
      </div>
      <div className="an-bar mt-2" aria-hidden="true">
        {parts.map(([key]) => (
          <span key={key} className={`an-seg an-${key}`} style={{ flexGrow: amounts[key] }} />
        ))}
      </div>
      <ul className="mt-4 space-y-2 text-sm">
        {parts.map(([key, label]) => (
          <li key={key} className="grid grid-cols-[auto_minmax(0,1fr)_auto_3.5rem] items-center gap-x-2">
            <span className={`an-dot an-${key}`} />
            <span>{label}</span>
            <span className="tabular-nums">{formatMoney(amounts[key])}</span>
            <span className={`text-right tabular-nums ${SOFT}`}>{budget.moneyIn > 0 ? formatPercent(amounts[key] / budget.moneyIn) : '—'}</span>
          </li>
        ))}
      </ul>
      {(budget.left < 0 || budget.unlisted < 0) && (
        <p className="mt-4 rounded-md bg-ledger-cell px-2.5 py-1.5 text-xs font-medium text-danger">
          {budget.left < 0
            ? `ที่อยู่กับหนี้รวมกันมากกว่าเงินเข้า ${formatMoney(-budget.left)} จึงไม่มีเงินเหลือให้แบ่ง`
            : `แบ่งเกิน 100% ไป ${-budget.unlisted}% ยอดแต่ละช่องรวมกันจึงมากกว่าเงินที่เหลือ`}
        </p>
      )}
    </div>
  )
}

// The app does not guess which splits are savings from their names: the owner says so here.
function SavingPicker({ splits, onChange }) {
  const marked = splits.some((row) => row.percent && row.saving)
  return (
    <div>
      <h3 className="text-sm font-semibold">ช่องไหนคือเงินออมหรือลงทุน</h3>
      <p className={`mt-1 text-xs ${SOFT}`}>
        แตะเพื่อเลือก แอปไม่เดาจากชื่อ{!marked && ' · ตอนนี้ยังไม่ได้เลือก จึงนับทุกช่องเป็นรายจ่าย'}
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        {splits.map((row, i) =>
          row.percent ? (
            <button
              key={i}
              type="button"
              aria-pressed={row.saving === true}
              onClick={() => onChange(setRow(splits, i, { saving: !row.saving }))}
              className={`inline-flex min-h-9 max-w-full items-center gap-1.5 rounded-full border px-3 text-sm transition-colors focus-visible:outline-ledger-cell ${
                row.saving ? 'border-mint bg-mint font-medium text-ink' : 'border-ledger-cell/40 hover:bg-white/10'
              }`}
            >
              {row.saving && <Check size={14} className="shrink-0" />}
              <span className="truncate">{row.name.trim() || 'ไม่มีชื่อ'}</span>
              <span className="tabular-nums">{row.percent}%</span>
            </button>
          ) : null,
        )}
      </div>
    </div>
  )
}

function Fact({ label, value, note }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-4 border-t border-white/15 py-2">
      <dt className="text-sm">
        {label}
        {note && <span className={`mt-1 block text-xs ${SOFT}`}>{note}</span>}
      </dt>
      <dd className={`text-right text-base tabular-nums ${value === null ? SOFT : 'font-semibold'}`}>{value ?? '—'}</dd>
    </div>
  )
}

function Figures({ facts, filled, splits, onSplits }) {
  const { budget, assets, income } = facts
  const marked = budget.splits.some((s) => s.saving)
  const skipped = income.skipped.map((row) => `“${row.name || 'ไม่มีชื่อ'}” (${row.every})`).join(', ')

  return (
    <div className="min-w-0">
      {!filled.any && (
        <p className="mb-4 text-sm">ยังไม่มีตัวเลขให้คิด กรอก Total ในงบ หรือเพิ่มสินทรัพย์ในตารางด้านบน แล้วผลจะขึ้นตรงนี้ทันที</p>
      )}
      {filled.budget && (
        <div className="mb-8 space-y-8">
          <Flow budget={budget} />
          {budget.splits.length > 0 && <SavingPicker splits={splits} onChange={onSplits} />}
        </div>
      )}
      <h3 className="pb-2 text-sm font-semibold">ตัวเลขที่คำนวณได้</h3>
      <dl>
        <Fact
          label="เหลือหลังหักที่อยู่และหนี้"
          value={filled.budget ? `${budget.left < 0 ? '−' : ''}฿${formatMoney(Math.abs(budget.left))}` : null}
          note={!filled.budget && 'กรอก Total ในงบก่อน'}
        />
        <Fact
          label="หนี้ต่อเงินเข้า"
          value={budget.debtShare === null ? null : formatPercent(budget.debtShare)}
          note={budget.debtShare === null ? 'ต้องมีเงินเข้าในงบก่อน' : `หนี้เดือนนี้ ${formatMoney(budget.debt)} จากเงินเข้า ${formatMoney(budget.moneyIn)}`}
        />
        <Fact
          label="รายจ่ายต่อเดือน ไม่รวมออม"
          value={filled.budget ? `฿${formatMoney(budget.spending)}` : null}
          note={
            !filled.budget
              ? 'กรอกงบก่อน'
              : marked
                ? 'ที่อยู่ + หนี้ + ช่องที่ไม่ได้เลือกเป็นเงินออม'
                : 'ที่อยู่ + หนี้ + ทุกช่องที่แบ่งไว้ เพราะยังไม่ได้เลือกช่องเงินออม'
          }
        />
        <Fact
          label="เงินสดอยู่ได้"
          value={assets.runwayMonths === null ? null : `${assets.runwayMonths > 999 ? '999+' : assets.runwayMonths.toFixed(1)} เดือน`}
          note={
            assets.runwayMonths !== null
              ? `เงินสด ${formatMoney(assets.cash)} หารด้วยรายจ่ายต่อเดือน ถ้าไม่มีรายได้เข้าเลย`
              : assets.cash > 0
                ? 'ต้องมีรายจ่ายในงบก่อน'
                : 'เพิ่มสินทรัพย์หมวดเงินสดก่อน'
          }
        />
        <Fact
          label="เงินสด : ลงทุน"
          value={assets.cashShare === null ? null : `${formatPercent(assets.cashShare)} : ${formatPercent(assets.investedShare)}`}
          note={assets.cashShare === null ? 'เพิ่มสินทรัพย์ก่อน' : `จากทรัพย์สินรวม ${formatMoney(assets.total)}`}
        />
        <Fact
          label="รายได้ต่อเดือน"
          value={filled.income && income.counted > 0 ? `฿${formatMoney(income.monthly)}` : null}
          note={
            !filled.income
              ? 'เพิ่มแถวในตารางรายได้ก่อน'
              : [
                  income.converted && 'รายการที่ไม่ใช่รายเดือนถูกเฉลี่ยเป็นต่อเดือนแล้ว',
                  skipped && `ไม่นับ ${skipped} เพราะไม่รู้ว่าเดือนละเท่าไร`,
                ]
                  .filter(Boolean)
                  .join(' · ') || 'จากตารางรายได้'
          }
        />
      </dl>
    </div>
  )
}

// ---------- Ollama ----------

// Asks our backend whether Ollama is there. Never rejects: "cannot tell" is a status too.
const lookForOllama = () =>
  api.get('/analysis/status').then(
    (data) => ({ ...data, phase: !data.running ? 'down' : data.models.length ? 'ready' : 'nomodel' }),
    () => ({ phase: 'down', reason: 'backend', host: '', models: [], privacy: 'remote', suggested: '' }),
  )

function useOllama() {
  const [status, setStatus] = useState({ phase: 'checking' })

  // `asked`: the button was pressed, so stay "looking" long enough to be seen.
  const check = useCallback((asked = false) => {
    if (asked) setStatus((s) => ({ ...s, looking: true }))
    const pause = new Promise((r) => setTimeout(r, asked ? 500 : 0))
    return Promise.all([lookForOllama(), pause]).then(([found]) => setStatus(found))
  }, [])

  useEffect(() => {
    lookForOllama().then(setStatus)
  }, [])

  // Coming back from the terminal after installing: look again without being asked.
  const waiting = status.phase === 'down' || status.phase === 'nomodel'
  useEffect(() => {
    if (!waiting) return
    const again = () => check()
    window.addEventListener('focus', again)
    return () => window.removeEventListener('focus', again)
  }, [waiting, check])

  return [status, check]
}

const IDLE = { phase: 'idle', text: '', error: null }
const BUSY = ['waiting', 'thinking', 'streaming']

function useExplanation() {
  const [run, setRun] = useState(IDLE)
  const current = useRef(null)

  const start = useCallback(async (model, facts, key) => {
    current.current?.abort()
    const controller = (current.current = new AbortController())
    const startedAt = Date.now()
    const end = (patch) => ({ ...patch, seconds: Math.round((Date.now() - startedAt) / 1000) })
    const mine = () => current.current === controller
    setRun({ ...IDLE, phase: 'waiting', model, key, startedAt })
    try {
      await streamAnswer('explain', { model, facts }, {
        signal: controller.signal,
        onEvent(event) {
          if (!mine()) return
          if (event.type === 'thinking') setRun((r) => ({ ...r, phase: 'thinking' }))
          if (event.type === 'text') setRun((r) => ({ ...r, phase: 'streaming', text: r.text + event.text }))
          if (event.type === 'done') setRun((r) => ({ ...r, ...end({ phase: 'done', cut: event.reason === 'length' }) }))
        },
      })
    } catch (err) {
      if (!mine()) return
      if (err.name === 'AbortError') setRun((r) => (r.text ? { ...r, ...end({ phase: 'stopped' }) } : IDLE))
      else setRun((r) => ({ ...r, ...end({ phase: 'error', error: { code: err.code || 'unknown', detail: err.code ? err.message : '' } }) }))
    }
  }, [])

  const stop = useCallback(() => current.current?.abort(), [])
  useEffect(() => stop, [stop])
  return [run, start, stop]
}

// Whole seconds since `since`, ticking while `on`.
function useSeconds(since, on) {
  const [now, setNow] = useState(since)
  useEffect(() => {
    if (!on) return
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [on])
  return Math.max(0, Math.round((now - since) / 1000))
}

// ---------- Pieces of the paper ----------

// A line of status text. A new wording rises in while the old one leaves upwards, and
// `active` runs a highlight across the letters for as long as the work is going on.
function StatusLine({ text, active = false, plain = false }) {
  const [shown, setShown] = useState(text)
  const [leaving, setLeaving] = useState(null)
  if (text !== shown) {
    setLeaving(shown)
    setShown(text)
  }
  useEffect(() => {
    if (leaving === null) return
    const timer = setTimeout(() => setLeaving(null), 220)
    return () => clearTimeout(timer)
  }, [leaving, shown])

  return (
    <span role="status" className="an-status text-sm">
      {leaving !== null && (
        <span key={`out-${leaving}`} aria-hidden="true" className="an-status-line is-exit">
          {leaving}
        </span>
      )}
      <span key={shown} data-text={shown} className={`an-status-line ${active ? 'is-shimmer' : ''} ${plain ? 'is-plain' : ''}`}>
        {shown}
      </span>
    </span>
  )
}

function Runs({ runs, live }) {
  return runs.map((run, i) => {
    // While the answer is arriving every word is its own element, so only new words fade in.
    const body = live
      ? words(run.text).map((word, j) => (
          <span key={j} className="an-word">
            {word}
          </span>
        ))
      : run.text
    return run.bold ? <strong key={i}>{body}</strong> : <span key={i}>{body}</span>
  })
}

// The model's words, drawn as text nodes only (see parseAnswer). `quiet`: the chat reads
// a finished answer out itself, once.
function Answer({ text, live, quiet }) {
  const blocks = useMemo(() => parseAnswer(text), [text])
  return (
    <div className="an-answer an-reveal is-answer" aria-live={quiet ? undefined : 'polite'} aria-busy={live}>
      {blocks.map((block, i) => {
        if (block.type === 'list' || block.type === 'steps') {
          const List = block.type === 'list' ? 'ul' : 'ol'
          return (
            <List key={i}>
              {block.items.map((runs, j) => (
                <li key={j}>
                  <Runs runs={runs} live={live} />
                </li>
              ))}
            </List>
          )
        }
        return (
          <p key={i} className={block.type === 'heading' ? 'an-heading' : undefined}>
            <Runs runs={block.items[0]} live={live} />
          </p>
        )
      })}
    </div>
  )
}

function Command({ children }) {
  const [copied, setCopied] = useState(false)
  async function copy() {
    try {
      await navigator.clipboard.writeText(children)
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
    } catch {
      // No clipboard here: the command can still be selected by hand.
    }
  }
  return (
    <span className="an-command mt-2 flex flex-wrap items-center justify-end gap-x-2 py-1 pr-1 pl-3">
      <code className="min-w-0 flex-1 py-1 text-sm [overflow-wrap:anywhere] select-all">{children}</code>
      <button type="button" onClick={copy} className="btn btn-ghost px-2.5 text-xs" aria-label={`คัดลอกคำสั่ง ${children}`}>
        {copied ? <Check size={14} /> : <Copy size={14} />}
        {copied ? 'คัดลอกแล้ว' : 'คัดลอก'}
      </button>
    </span>
  )
}

const SETUP = {
  backend: ['ติดต่อเซิร์ฟเวอร์ของแอปไม่ได้', 'ตรวจว่า backend ยังเปิดอยู่ แล้วกดตรวจอีกครั้ง ตัวเลขที่คำนวณไว้ยังใช้ได้ตามปกติ'],
  bad_url: ['ที่อยู่ของ Ollama ตั้งไว้ไม่ถูก', 'แก้ค่า OLLAMA_URL ใน backend/.env ให้เป็นที่อยู่แบบ http://127.0.0.1:11434 แล้วเปิด backend ใหม่'],
}

// Ollama is missing, or has no model yet: what to do about it, in order.
function Setup({ status, onCheck }) {
  const noModel = status.phase === 'nomodel'
  const elsewhere = status.privacy === 'remote'
  const [title, lead] =
    SETUP[status.reason] ??
    (noModel
      ? ['Ollama เปิดอยู่ แต่ยังไม่มีโมเดล', 'ดาวน์โหลดโมเดลสักตัวก่อน ทำครั้งเดียวพอ']
      : elsewhere
        ? [`ติดต่อ Ollama ที่ ${status.host} ไม่ได้`, 'ตรวจว่าเครื่องนั้นเปิด Ollama อยู่ แล้วกดตรวจอีกครั้ง']
        : status.reason === 'not_ollama'
          ? [`โปรแกรมที่ตอบจาก ${status.host} ไม่ใช่ Ollama`, 'ตัวเลขที่คำนวณไว้ใช้ได้ตามปกติ ถ้าอยากให้ AI ช่วยเล่า ทำตามนี้']
          : ['ยังไม่พบ Ollama ในเครื่องนี้', 'ตัวเลขที่คำนวณไว้ใช้ได้ตามปกติ ถ้าอยากให้ AI ช่วยเล่า ทำตามนี้'])
  const steps = !SETUP[status.reason] && (noModel || !elsewhere)

  return (
    <div className="an-reveal">
      <h3 className="text-base font-semibold">{title}</h3>
      <p className="mt-1 text-sm text-muted">{lead}</p>
      {steps && (
        <ol className="mt-4 space-y-4 text-sm">
          {!noModel && (
            <Step n={1}>
              ติดตั้ง Ollama (ฟรี) จาก{' '}
              <a href="https://ollama.com/download" target="_blank" rel="noreferrer" className="font-medium text-accent underline underline-offset-2">
                ollama.com
              </a>
            </Step>
          )}
          <Step n={noModel ? 1 : 2}>
            เปิด Terminal แล้วรันคำสั่งนี้ ครั้งแรกจะดาวน์โหลดโมเดล รอจนขึ้นให้พิมพ์ข้อความได้
            <Command>{`ollama run ${status.suggested}`}</Command>
          </Step>
          <Step n={noModel ? 2 : 3}>กลับมาหน้านี้ แล้วกดตรวจอีกครั้ง</Step>
        </ol>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
        <button type="button" onClick={() => onCheck(true)} disabled={status.looking} className="btn btn-primary">
          <RefreshCw size={15} className={status.looking ? 'animate-spin motion-reduce:animate-none' : ''} />
          {status.looking ? 'กำลังตรวจ…' : 'ตรวจอีกครั้ง'}
        </button>
        {status.host && !SETUP[status.reason] && <p className="text-xs text-muted">มองหาที่ {status.host}</p>}
      </div>
    </div>
  )
}

function Step({ n, children }) {
  return (
    <li className="grid grid-cols-[1.5rem_minmax(0,1fr)] gap-x-2">
      <span className="flex size-6 items-center justify-center rounded-full bg-accent text-xs font-semibold text-white tabular-nums">{n}</span>
      <div className="min-w-0 pt-0.5">{children}</div>
    </li>
  )
}

const FAILED = {
  network: 'ติดต่อเซิร์ฟเวอร์ของแอปไม่ได้ ตรวจว่า backend ยังเปิดอยู่',
  ollama_down: 'ติดต่อ Ollama ไม่ได้ อาจถูกปิดไปแล้ว เปิด Ollama แล้วลองอีกครั้ง',
  model_missing: 'ไม่มีโมเดลนี้ใน Ollama แล้ว เลือกโมเดลอื่น หรือดาวน์โหลดใหม่',
  timeout: 'โมเดลเงียบไปนานเกิน จึงหยุดรอ เครื่องอาจรับโมเดลนี้ไม่ไหว ลองอีกครั้งหรือใช้โมเดลที่เล็กลง',
  ollama_error: 'Ollama แจ้งข้อผิดพลาดระหว่างทำงาน',
  incomplete: 'Ollama หยุดกลางทาง คำตอบจึงยังไม่จบ',
  empty: 'โมเดลไม่ได้ตอบอะไรกลับมา ลองอีกครั้ง',
  replaced: 'มีการขอวิเคราะห์ใหม่จากอีกหน้าต่าง รอบนี้จึงถูกยกเลิก',
  invalid: 'ตัวเลขชุดนี้ส่งไปวิเคราะห์ไม่ได้',
}

function Failure({ error, partial }) {
  return (
    <div role="alert" className="an-reveal flex gap-2 rounded-lg bg-danger/10 p-4 text-sm">
      <CircleAlert size={18} className="mt-0.5 shrink-0 text-danger" />
      <div className="min-w-0">
        <p className="font-medium">{FAILED[error.code] ?? 'วิเคราะห์ไม่สำเร็จ ลองอีกครั้ง'}</p>
        {partial && error.code !== 'incomplete' && <p className="mt-1 text-muted">ข้อความด้านบนคือส่วนที่ได้มาก่อนจะหยุด</p>}
        {error.detail && ['ollama_error', 'invalid', 'unknown'].includes(error.code) && (
          <p lang="en" className="mt-1 text-xs break-words text-muted">
            {error.detail}
          </p>
        )}
      </div>
    </div>
  )
}

function Ask({ models, model, onModel, onAsk, again, urgent, disabled, buttonRef }) {
  return (
    <div className="flex flex-wrap items-end gap-4">
      {models.length > 1 ? (
        <label className="min-w-0 flex-1 basis-48 text-xs text-muted">
          โมเดล
          <select value={model} onChange={(e) => onModel(e.target.value)} className="input mt-1 text-ink">
            {models.map((m) => (
              <option key={m.name} value={m.name}>
                {[m.name, m.parameters, m.remote && 'คลาวด์'].filter(Boolean).join(' · ')}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <p className="min-w-0 flex-1 basis-48 text-xs text-muted">
          โมเดล
          <span className="mt-1 block truncate py-2 text-sm font-medium text-ink">{model}</span>
        </p>
      )}
      <button ref={buttonRef} type="button" onClick={onAsk} disabled={disabled} className={`btn ${again && !urgent ? 'btn-secondary' : 'btn-primary'}`}>
        {again ? <RotateCw size={15} /> : <Lightbulb size={15} />}
        {again ? 'วิเคราะห์อีกครั้ง' : 'อธิบายตัวเลขให้ฟัง'}
      </button>
    </div>
  )
}

const CHIP = {
  checking: ['กำลังมองหา Ollama…', 'bg-ledger-cell/40'],
  down: ['ไม่พบ Ollama', 'an-debt'],
  nomodel: ['ยังไม่มีโมเดล', 'an-housing'],
  ready: ['Ollama พร้อม', 'an-saving'],
}

const PRIVACY = {
  'this-computer': () => 'ตัวเลขและคำถามถูกส่งให้ Ollama ในเครื่องนี้เท่านั้น ไม่ออกอินเทอร์เน็ต',
  server: () => 'ตัวเลขและคำถามถูกส่งให้ Ollama บนเครื่องที่รันแอปนี้ ไม่ส่งต่อไปที่อื่น',
  remote: (host) => `ตัวเลขและคำถามจะถูกส่งไปให้ Ollama ที่ ${host} ซึ่งไม่ใช่เครื่องนี้`,
}

// ---------- The conversation ----------

const CHAT_KEY = 'analysis_chat'
const MAX_QUESTION = 1000 // keep in step with MAX_QUESTION_CHARS in backend/src/routes/analysis.js
const SENT_TURNS = 10 // keeps the request small; the backend decides how many fit the model

// The conversation lives in this browser tab only, never on the server.
// A turn is { id, q, a, state: 'live' | 'done' | 'stopped' | 'error', error, cut, changed }.
function savedChat() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(CHAT_KEY))
    const whole = saved.turns.every((t) => typeof t.q === 'string' && typeof t.a === 'string')
    if (whole && typeof saved.draft === 'string') return saved
  } catch {
    // nothing saved, or storage is blocked
  }
  return { turns: [], draft: '', key: '' }
}

// What the model is told was said before: finished exchanges only, so a question that
// failed never leaves a hole in it.
const spoken = (turns) =>
  turns
    .filter((t) => t.a && t.state !== 'error')
    .slice(-SENT_TURNS)
    .flatMap((t) => [
      { role: 'user', content: t.q },
      { role: 'assistant', content: t.a },
    ])

function useChat() {
  const [saved] = useState(savedChat)
  const [turns, setTurns] = useState(saved.turns)
  const [draft, setDraft] = useState(saved.draft)
  const [figures, setFigures] = useState(saved.key) // the figures the last answer was given
  const [live, setLive] = useState(null) // the answer being written: { phase, text, startedAt }
  const [heard, setHeard] = useState('') // for screen readers: a whole answer, once
  const current = useRef(null)

  useEffect(() => {
    // Reloading while an answer is on its way puts the question back in the box.
    const pending = turns.find((t) => t.state === 'live')
    try {
      sessionStorage.setItem(CHAT_KEY, JSON.stringify({ turns: turns.filter((t) => t !== pending), draft: draft || pending?.q || '', key: figures }))
    } catch {
      // storage blocked or full: the conversation lasts until the page is closed
    }
  }, [turns, draft, figures])

  // `again` is the turn being asked a second time; the new one takes its place.
  async function ask(q, { model, facts, key, explanation }, again) {
    const controller = (current.current = new AbortController())
    const mine = () => current.current === controller
    const before = turns.filter((t) => t !== again)
    const id = Date.now()
    let text = ''
    const settle = (patch) => {
      if (!mine()) return
      setLive(null)
      setFigures(key)
      setTurns((all) => all.map((t) => (t.id === id ? { ...t, a: text, ...patch } : t)))
    }
    setTurns([...before, { id, q, a: '', state: 'live', changed: again?.changed || (before.length > 0 && figures !== key) }])
    setLive({ phase: 'waiting', text, startedAt: id })
    setHeard('')
    try {
      await streamAnswer(
        'chat',
        { model, facts, explanation, messages: [...spoken(before), { role: 'user', content: q }] },
        {
          signal: controller.signal,
          onEvent(event) {
            if (!mine()) return
            if (event.type === 'thinking') setLive((l) => ({ ...l, phase: 'thinking' }))
            if (event.type === 'text') {
              const now = (text += event.text)
              setLive((l) => ({ ...l, phase: 'streaming', text: now }))
            }
            if (event.type === 'done') {
              settle({ state: 'done', cut: event.reason === 'length' })
              setHeard(`AI ตอบแล้ว: ${text.replace(/[*#`]/g, '')}`)
            }
          },
        },
      )
    } catch (err) {
      if (err.name !== 'AbortError') settle({ state: 'error', error: { code: err.code || 'unknown', detail: err.code ? err.message : '' } })
      else if (text) settle({ state: 'stopped' })
      else if (mine()) {
        // Stopped before a word came: as if it was never sent.
        setLive(null)
        setTurns(before)
        setDraft((typed) => typed || q)
      }
    }
  }

  const stop = () => current.current?.abort()
  function clear() {
    stop()
    current.current = null
    setTurns([])
    setLive(null)
    setHeard('')
  }
  useEffect(() => () => current.current?.abort(), [])

  return { turns, live, draft, setDraft, heard, ask, stop, clear }
}

// Questions to start from, made only from what has been filled in.
const ideas = ({ budget, assets }, filled) =>
  [
    filled.budget && budget.left < 0 && 'ทำไมเดือนนี้ติดลบ ควรแก้ตรงไหนก่อน',
    budget.unlistedAmount > 0 && `เงินที่ยังไม่ได้แบ่ง ${formatMoney(budget.unlistedAmount)} บาท เอาไปทำอะไรดี`,
    budget.debt > 0 && budget.moneyIn > 0 && 'หนี้เดือนนี้หนักไปไหมเมื่อเทียบกับเงินเข้า',
    assets.runwayMonths !== null && 'เงินสดที่มีอยู่ได้กี่เดือน พอไหม',
    filled.budget && 'เดือนนี้เงินไปอยู่ตรงไหนมากที่สุด',
    filled.assets && 'สัดส่วนเงินสดกับเงินลงทุนของฉันเป็นอย่างไร',
    filled.income && filled.budget && 'รายได้ต่อเดือนกับเงินเข้าในงบตรงกันไหม',
    filled.income && 'รายได้ต่อเดือนของฉันรวมแล้วเท่าไร',
  ]
    .filter(Boolean)
    .slice(0, 3)

function Turn({ turn, live, status, onRetry }) {
  const text = live ? live.text : turn.a
  return (
    <div className="an-turn">
      {turn.changed && (
        <p className="an-changed text-sm">
          <History size={14} className="shrink-0" />
          ตัวเลขในตารางเปลี่ยน คำตอบจากนี้ใช้ตัวเลขใหม่
        </p>
      )}
      <p className="an-ask an-reveal">
        <span className="sr-only">คุณถาม: </span>
        {turn.q}
      </p>
      {status && <StatusLine text={status} active />}
      {text && (
        <>
          <span className="sr-only">AI ตอบ:</span>
          <Answer text={text} live={live?.phase === 'streaming'} quiet />
        </>
      )}
      {turn.state === 'stopped' && <p className="text-sm text-muted">หยุดไว้กลางทาง</p>}
      {turn.cut && <p className="text-sm text-muted">คำตอบยาวเกินที่ตั้งไว้ ตอนท้ายจึงถูกตัด</p>}
      {turn.error && <Failure error={turn.error} partial={Boolean(text)} />}
      {turn.error && onRetry && (
        <button type="button" onClick={onRetry} className="btn btn-secondary justify-self-start">
          <RotateCw size={15} /> ถามอีกครั้ง
        </button>
      )}
    </div>
  )
}

// `about` is what every question is sent with: the model, the figures as they are now and
// the explanation, if one has been written. `held`: the model is busy explaining.
function Chat({ chat, ready, held, about, starters }) {
  const { turns, live, draft } = chat
  const id = useId()
  const box = useRef(null)
  const thread = useRef(null)
  const view = useRef({ atEnd: true, top: 0 })
  const seconds = useSeconds(live?.startedAt ?? 0, Boolean(live))
  const question = draft.trim()
  const status = {
    waiting: seconds < 6 ? 'กำลังส่งคำถามให้โมเดล…' : 'กำลังโหลดโมเดลเข้าหน่วยความจำ ครั้งแรกจะนานหน่อย…',
    thinking: 'โมเดลกำลังคิด…',
  }[live?.phase]

  // Follows the conversation down as it grows, but only while the reader is at its end, and
  // only inside its own box: the page is never scrolled.
  const open = turns.length > 0
  useEffect(() => {
    const el = thread.current
    if (!el) return
    const grown = new ResizeObserver(() => {
      if (view.current.atEnd) el.scrollTop = el.scrollHeight
    })
    grown.observe(el)
    grown.observe(el.firstElementChild)
    return () => grown.disconnect()
  }, [open])

  function send(q, again) {
    if (!q || live || held) return
    view.current.atEnd = true
    if (q === question) chat.setDraft('')
    chat.ask(q, about, again)
    box.current.focus({ preventScroll: true })
  }

  return (
    <div className="an-reveal space-y-4 border-t border-ink/10 pt-4">
      {open && (
        <>
          <div className="flex items-center justify-between gap-4">
            <p className="text-sm font-medium">บทสนทนา</p>
            <button
              type="button"
              onClick={() => {
                chat.clear()
                box.current?.focus({ preventScroll: true })
              }}
              className="btn btn-ghost px-2.5"
            >
              <Trash2 size={14} /> ล้างแชท
            </button>
          </div>
          <div
            ref={thread}
            role="log"
            aria-live="off"
            aria-label="บทสนทนากับ AI"
            tabIndex={0}
            className="an-thread"
            onScroll={(e) => {
              // Only the reader scrolls upwards; an answer growing faster than we follow is not a reason to let go.
              const el = e.currentTarget
              if (el.scrollHeight - el.scrollTop - el.clientHeight < 32) view.current.atEnd = true
              else if (el.scrollTop < view.current.top) view.current.atEnd = false
              view.current.top = el.scrollTop
            }}
          >
            <div className="an-turns">
              {turns.map((turn) => (
                <Turn
                  key={turn.id}
                  turn={turn}
                  live={turn.state === 'live' ? live : null}
                  status={turn.state === 'live' ? status : null}
                  onRetry={ready && !live && !held ? () => send(turn.q, turn) : null}
                />
              ))}
            </div>
          </div>
        </>
      )}
      <p role="status" className="sr-only">
        {chat.heard}
      </p>

      {ready && (
        <>
          {!open && starters.length > 0 && (
            <div>
              <p className="text-sm text-muted">ลองถามแบบนี้</p>
              <ul className="mt-2 space-y-2">
                {starters.map((q) => (
                  <li key={q}>
                    <button
                      type="button"
                      onClick={() => send(q)}
                      disabled={held}
                      className="flex min-h-11 w-full items-center justify-between gap-4 rounded-lg bg-ink/5 px-4 py-2 text-left text-sm transition-colors hover:bg-ink/10 disabled:opacity-50"
                    >
                      <span className="min-w-0 [overflow-wrap:anywhere]">{q}</span>
                      <ArrowUpRight size={16} className="shrink-0 text-muted" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div>
            <label htmlFor={id} className="text-sm font-medium">
              ถาม AI เรื่องตัวเลขชุดนี้
            </label>
            <div className="an-compose mt-2">
              <textarea
                ref={box}
                id={id}
                rows={2}
                value={draft}
                maxLength={MAX_QUESTION}
                enterKeyHint="send"
                placeholder="พิมพ์คำถามที่นี่"
                aria-describedby={`${id}-note`}
                onChange={(e) => chat.setDraft(e.target.value)}
                onKeyDown={(e) => {
                  // Enter that only picks a word in a Thai or other input method is not a send.
                  if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing || e.keyCode === 229) return
                  e.preventDefault()
                  send(question)
                }}
              />
              <button
                type="button"
                onClick={() => {
                  if (live) chat.stop()
                  else send(question)
                  box.current.focus({ preventScroll: true })
                }}
                disabled={!live && (!question || held)}
                aria-label={live ? 'หยุดตอบ' : 'ส่งคำถาม'}
                className="btn btn-primary size-9 p-0"
              >
                <span key={live ? 'stop' : 'send'} className="icon-in">
                  {live ? <Square size={13} fill="currentColor" /> : <ArrowUp size={18} />}
                </span>
              </button>
            </div>
            <p id={`${id}-note`} className="mt-2 text-sm text-muted">
              ตัวเลขที่ AI คิดขึ้นเองอาจผิด ควรตรวจซ้ำก่อนใช้
              <span className="max-sm:hidden"> · Enter ส่ง · Shift+Enter ขึ้นบรรทัดใหม่</span>
              {draft.length > MAX_QUESTION - 100 && (
                <span className="tabular-nums">
                  {' '}
                  · {draft.length}/{MAX_QUESTION}
                </span>
              )}
            </p>
          </div>
        </>
      )}
    </div>
  )
}

// ---------- The panel ----------

// "วิเคราะห์": the figures worked out from the tables above, and a model running in Ollama
// on this computer that explains them and answers questions about them.
export default function AnalysisPanel({ money, onChange }) {
  const facts = useMemo(() => moneyFacts(money), [money])
  const filled = factsFilled(facts)
  const key = JSON.stringify(facts)

  const [status, check] = useOllama()
  const [run, start, stop] = useExplanation()
  const chat = useChat()
  const [picked, setPicked] = useState(() => {
    try {
      return localStorage.getItem(MODEL_KEY) || ''
    } catch {
      return ''
    }
  })

  const models = status.models ?? []
  const model = models.find((m) => m.name === picked) ?? models[0]
  const busy = BUSY.includes(run.phase)
  const seconds = useSeconds(run.startedAt ?? 0, busy)
  const stale = run.text && run.key !== key

  function pick(name) {
    setPicked(name)
    try {
      localStorage.setItem(MODEL_KEY, name)
    } catch {
      // storage blocked: the choice lasts until the page is closed
    }
  }

  // Ollama went away or lost the model while answering: show the way back, not a dead button.
  const failure = run.error?.code
  const chatFailure = chat.turns.at(-1)?.error?.code
  useEffect(() => {
    if ([failure, chatFailure].some((code) => code === 'ollama_down' || code === 'model_missing')) check()
  }, [failure, chatFailure, check])

  // The ask and stop buttons take each other's place: hand keyboard focus over instead of losing it.
  const askButton = useRef(null)
  const stopButton = useRef(null)
  const followFocus = useRef(false)
  useEffect(() => {
    if (!followFocus.current) return
    // Only when nothing else has taken the focus in the meantime.
    if (document.activeElement === document.body) (busy ? stopButton : askButton).current?.focus({ preventScroll: true })
    if (!busy) followFocus.current = false
  }, [busy])

  const [chip, dot] = CHIP[status.looking ? 'checking' : status.phase]
  const running = {
    waiting: seconds < 6 ? 'กำลังส่งตัวเลขให้โมเดล…' : 'กำลังโหลดโมเดลเข้าหน่วยความจำ ครั้งแรกจะนานหน่อย…',
    thinking: 'โมเดลกำลังคิด…',
    streaming: 'กำลังเขียนคำอธิบาย…',
    done: 'เขียนเสร็จแล้ว',
    stopped: 'หยุดไว้กลางทาง',
    error: 'ไม่สำเร็จ',
  }[run.phase]

  return (
    <section lang="th" aria-label="วิเคราะห์" className="analysis ledger-panel p-5 sm:p-6">
      <h2 className="flex items-center gap-2 text-2xl font-semibold">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-white/12">
          <Lightbulb size={18} />
        </span>
        วิเคราะห์
      </h2>
      <p className={`mt-2 max-w-[62ch] text-sm text-balance ${SOFT}`}>
        ตัวเลขทุกตัวคิดจากตารางด้านบนด้วยสูตรตายตัว ส่วน AI มีหน้าที่เล่าให้ฟังว่าตัวเลขพวกนี้บอกอะไร ไม่ได้เป็นคนคิดเลข
      </p>

      <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <Figures facts={facts} filled={filled} splits={money.budget.splits} onSplits={(splits) => onChange({ budget: { ...money.budget, splits } })} />

        {/* Stays in view beside the long list of figures. */}
        <div className="min-w-0 lg:sticky lg:top-20 lg:self-start">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
            <h3 className="text-sm font-semibold">ให้ AI เล่าให้ฟัง</h3>
            <p className="flex items-center gap-2">
              <span className={`size-2 shrink-0 rounded-full ${dot}`} />
              <StatusLine text={chip} active={status.phase === 'checking' || status.looking} />
            </p>
          </div>

          <div className="an-paper mt-2 space-y-4 p-4 sm:p-5">
            {run.phase !== 'idle' && (
              <>
                <div className="flex min-h-9 items-center gap-4">
                  <div className="min-w-0 flex-1">
                    <StatusLine text={running} active={busy} plain={!busy} />
                  </div>
                  <p className="shrink-0 text-xs text-muted tabular-nums">{busy ? seconds : run.seconds} วิ</p>
                  {busy && (
                    <button ref={stopButton} type="button" onClick={stop} className="btn btn-secondary">
                      <Square size={13} fill="currentColor" /> หยุด
                    </button>
                  )}
                </div>
                {stale && (
                  <p className="an-reveal flex gap-2 rounded-lg bg-ember/12 p-4 text-sm">
                    <History size={18} className="mt-0.5 shrink-0 text-ember" />
                    <span>
                      <span className="font-medium">ตัวเลขเปลี่ยนไปแล้ว</span> คำอธิบายนี้เขียนจากตัวเลขชุดก่อน กดวิเคราะห์อีกครั้งเพื่อให้ตรงกับตอนนี้
                    </span>
                  </p>
                )}
                {run.text && <Answer text={run.text} live={run.phase === 'streaming'} />}
                {run.cut && <p className="text-xs text-muted">คำตอบยาวเกินที่ตั้งไว้ ตอนท้ายจึงถูกตัด</p>}
                {run.error && <Failure error={run.error} partial={Boolean(run.text)} />}
              </>
            )}

            {!busy &&
              (status.phase === 'checking' ? (
                <div className="flex min-h-24 items-center">
                  <StatusLine text="กำลังมองหา Ollama ในเครื่อง…" active />
                </div>
              ) : status.phase !== 'ready' ? (
                <Setup status={status} onCheck={check} />
              ) : (
                <div className={run.phase === 'idle' ? 'an-reveal space-y-4' : 'border-t border-ink/10 pt-4'}>
                  {run.phase === 'idle' && (
                    <p className="max-w-[62ch] text-base">
                      {filled.any
                        ? 'ให้โมเดลในเครื่องอ่านตัวเลขชุดนี้ แล้วเล่าว่าเดือนนี้เป็นอย่างไร มีตรงไหนน่าดู และลองทำอะไรได้บ้าง'
                        : 'Ollama พร้อมแล้ว แต่ยังไม่มีตัวเลขให้อธิบาย กรอกงบหรือสินทรัพย์ในตารางด้านบนก่อน'}
                    </p>
                  )}
                  <Ask
                    models={models}
                    model={model.name}
                    onModel={pick}
                    buttonRef={askButton}
                    onAsk={() => {
                      followFocus.current = true
                      start(model.name, facts, key)
                    }}
                    again={run.phase !== 'idle'}
                    urgent={Boolean(stale)}
                    disabled={!filled.any || Boolean(chat.live)}
                  />
                </div>
              ))}

            {(status.phase === 'ready' || chat.turns.length > 0) && (
              <Chat
                chat={chat}
                ready={status.phase === 'ready'}
                held={busy}
                about={{ model: model?.name, facts, key, explanation: ['done', 'stopped'].includes(run.phase) ? run.text : undefined }}
                starters={ideas(facts, filled)}
              />
            )}
          </div>

          <p className={`mt-4 text-xs ${SOFT}`}>
            AI อธิบายและตอบผิดได้ ให้ยึดตัวเลขที่คำนวณไว้เป็นหลัก · ไม่ใช่คำแนะนำการลงทุน
            {status.phase !== 'checking' && status.reason !== 'backend' && status.reason !== 'bad_url' && (
              <> · {model?.remote ? 'โมเดลนี้รันบนคลาวด์ของ Ollama ตัวเลขจะถูกส่งออกจากเครื่องนี้' : PRIVACY[status.privacy](status.host)}</>
            )}
          </p>
        </div>
      </div>
    </section>
  )
}
