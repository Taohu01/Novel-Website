import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import cloud1 from '../assets/studio/cloud-1.png'
import cloud2 from '../assets/studio/cloud-2.png'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { api } from '../lib/api'
import { plural } from '../lib/format'
import { replay } from '../lib/motion'
import { useApi } from '../lib/useApi'

// A diary calendar after the "coffeelings" extension: warm coffee colours, lowercase italic month
// title, one small square per day. Tap a day to write a short line about what you did; the lines of
// the month are counted underneath ("hotpot x2"). The sea stickers from the old calendar stay.
const STICKER_FILES = import.meta.glob('../assets/calendar/*.png', { eager: true, import: 'default' })
const MONTH_STICKERS = [
  'jellyfish',
  'shell-conch',
  'shark',
  'manta',
  'starfish',
  'scallop',
  'whale-small',
  'coral',
  'pearl-shell',
  'spiral',
  'whale-shark',
  'fish-blue',
]
const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S']

// A day's pixel gets darker, like a darker roast, the more things were written on it.
const ROASTS = ['bg-coffee-mid text-coffee-cream', 'bg-coffee-deep text-coffee-cream', 'bg-coffee-ink text-coffee-cream']

const monthName = new Intl.DateTimeFormat('en', { month: 'long' })
const dayName = new Intl.DateTimeFormat('en', { weekday: 'long', month: 'short', day: 'numeric' })
const currentDate = () => new Date()
const dateKey = (year, month, day) => `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
const keyOf = (date) => dateKey(date.getFullYear(), date.getMonth(), date.getDate())

// A day's line can hold several things, separated by commas.
const splitThings = (line) =>
  line
    .split(/[,，、]/)
    .map((s) => s.trim())
    .filter(Boolean)
const sameThing = (s) => s.toLowerCase().replace(/\s+/g, ' ')

// What was done this month: every thing once, with how many times and on which days.
function summarise(monthEntries) {
  const groups = new Map()
  for (const { day, text } of monthEntries) {
    for (const thing of splitThings(text)) {
      const key = sameThing(thing)
      const group = groups.get(key) ?? { key, label: thing, count: 0, days: [] }
      group.count += 1
      if (!group.days.includes(day)) group.days.push(day)
      groups.set(key, group)
    }
  }
  return [...groups.values()].map((g) => ({ ...g, days: g.days.sort((a, b) => a - b) })).sort((a, b) => b.count - a.count || b.days.at(-1) - a.days.at(-1))
}

// Lines typed but not saved yet, kept in this browser so a refresh or another page does not lose them.
function readDrafts(key) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? {}
  } catch {
    return {}
  }
}

// `draft` is what was typed and not saved yet, kept by the calendar so looking at another day does not lose it.
function DayNote({ date, saved, draft = saved, ready, focus, reveal, onDraft, onSave }) {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const line = draft.trim()
  const unsaved = line !== saved
  // A line of nothing but commas holds no thing to count.
  const canSave = ready && !busy && unsaved && (line === '' || splitThings(line).length > 0)

  async function save(line) {
    setBusy(true)
    try {
      await onSave(date, line)
    } catch (err) {
      toast(err.message, { tone: 'error' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        if (canSave) save(line)
      }}
      className={`mt-4 rounded-2xl bg-coffee-cream/80 p-3.5 text-coffee-ink ${reveal ? 'rise-in' : ''}`}
    >
      {/* The form is made anew for each day, so the date swaps in when another day is picked. */}
      <label htmlFor="diary-line" className="swap-in font-display text-lg italic">
        {dayName.format(new Date(`${date}T00:00:00`))}
      </label>
      <div className="mt-2 flex gap-2">
        <input
          id="diary-line"
          autoFocus={focus}
          value={draft}
          maxLength={120}
          readOnly={!ready}
          onChange={(e) => onDraft(date, e.target.value)}
          placeholder={ready ? 'what did you do?' : ''}
          className="min-w-0 flex-1 rounded-xl border border-coffee-tan bg-white/70 px-3 py-2 text-sm text-coffee-ink outline-none placeholder:text-coffee-ink/45 focus:border-coffee-deep focus:ring-2 focus:ring-coffee-deep/20"
        />
        <button
          disabled={!canSave}
          className="rounded-xl bg-coffee-deep px-4 text-sm font-medium text-coffee-cream transition hover:bg-coffee-ink disabled:opacity-40"
        >
          Save
        </button>
      </div>
      <p className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-coffee-ink/65">
        <span>{ready && unsaved ? 'Not saved yet. Press Enter or Save.' : 'More than one thing? Separate them with commas.'}</span>
        {saved && (
          <button type="button" disabled={busy} onClick={() => save('')} className="underline hover:text-coffee-ink">
            Clear this day
          </button>
        )}
      </p>
    </form>
  )
}

export default function DiaryCalendar() {
  const diary = useApi('/diary')
  const [offset, setOffset] = useState(0) // months away from the current one
  const [selected, setSelected] = useState(() => keyOf(currentDate()))
  const { user } = useAuth()
  const draftsKey = `diary_drafts:${user?.id}`
  const [drafts, setDrafts] = useState(() => readDrafts(draftsKey)) // typed but not saved, by day
  const [focusNote, setFocusNote] = useState(false) // true once a day was tapped, so the note takes the cursor
  const [revealNote, setRevealNote] = useState(false) // the note appeared where the "tap a day" hint was
  const [before, setBefore] = useState(null) // what the month's list held before the last save, to bring in only what is new
  const panel = useRef(null)

  useEffect(() => {
    try {
      if (Object.keys(drafts).length) localStorage.setItem(draftsKey, JSON.stringify(drafts))
      else localStorage.removeItem(draftsKey)
    } catch {
      // Storage is full or blocked: the draft still lives on this page.
    }
  }, [drafts, draftsKey])

  const today = currentDate()
  const view = new Date(today.getFullYear(), today.getMonth() + offset, 1)
  const year = view.getFullYear()
  const month = view.getMonth()
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const leading = view.getDay() // blank cells before the 1st, weeks start on Sunday
  const lines = new Map((diary.data ?? []).map((e) => [e.date, e.text]))
  const todayKey = keyOf(today)

  const monthEntries = []
  for (let day = 1; day <= daysInMonth; day++) {
    const text = lines.get(dateKey(year, month, day))
    if (text) monthEntries.push({ day, text })
  }
  const things = summarise(monthEntries)
  const monthId = `${year}-${month}`
  const known = before?.month === monthId ? before.counts : null
  const sticker = STICKER_FILES[`../assets/calendar/${MONTH_STICKERS[month]}.png`]

  function go(next) {
    // The title and the days come in from the side the month was asked from.
    const play = next === 0 ? 'month-today' : next > offset ? 'month-next' : 'month-prev'
    for (const el of panel.current.querySelectorAll('[data-month]')) replay(el, play)
    setBefore(null)
    setRevealNote(next === 0)
    setOffset(next)
    // Back on this month the cursor is on today; on another month no day is picked yet.
    setSelected(next === 0 ? todayKey : null)
    setFocusNote(false)
  }

  function pick(day) {
    setRevealNote(selected === null)
    setSelected(dateKey(year, month, day))
    setFocusNote(true)
  }

  async function save(date, line) {
    const result = await api.put(`/diary/${date}`, { text: line })
    // Drop the draft that was just saved, but keep anything typed while it was on its way.
    setDrafts(({ [date]: draft = '', ...rest }) => (line && draft.trim() !== line ? { ...rest, [date]: draft } : rest))
    setBefore({ month: monthId, counts: new Map(things.map((thing) => [thing.key, thing.count])) })
    replay(panel.current?.querySelector(`[data-date="${date}"]`), 'stamp')
    diary.setData((list = []) => {
      const rest = list.filter((e) => e.date !== date)
      return (result ? [...rest, result] : rest).sort((a, b) => a.date.localeCompare(b.date))
    })
  }

  return (
    <div className="relative mx-auto w-full max-w-[34rem]">
      <img src={cloud1} alt="" aria-hidden="true" className="calendar-cloud is-top-left" />
      {/* The extra top padding keeps the heading clear of the cloud on the corner. */}
      <div ref={panel} className="coffee-panel relative rounded-[1.75rem] border p-5 pt-10 pb-10 text-coffee-ink sm:p-6 sm:pt-12 sm:pb-14">
        <div className="flex items-center justify-between gap-2">
          <p className="flex items-center gap-2 text-sm font-medium">
            <span className="flex size-7 items-center justify-center rounded-md bg-coffee-cream/70 text-coffee-deep">
              <CalendarDays size={15} />
            </span>
            Diary
          </p>
          <div className="flex items-center gap-1">
            {offset !== 0 && (
              <button onClick={() => go(0)} className="pop-in rounded-full bg-coffee-cream/70 px-3 py-1 text-xs font-medium hover:bg-coffee-cream">
                Today
              </button>
            )}
            <button onClick={() => go(offset - 1)} className="rounded-full p-1.5 hover:bg-coffee-cream/50" title="Previous month" aria-label="Previous month">
              <ChevronLeft size={18} />
            </button>
            <button onClick={() => go(offset + 1)} className="rounded-full p-1.5 hover:bg-coffee-cream/50" title="Next month" aria-label="Next month">
              <ChevronRight size={18} />
            </button>
          </div>
        </div>

        <div className="mt-5 flex items-end justify-between gap-3">
          <div data-month="">
            <h2 className="font-display text-4xl leading-none font-medium italic sm:text-5xl">{monthName.format(view).toLowerCase()}</h2>
            <p className="mt-2 text-xs text-coffee-ink/75">
              {year} · {plural(monthEntries.length, 'day')} noted
            </p>
          </div>
          {sticker && <img data-month="" src={sticker} alt="" aria-hidden="true" className="h-14 w-auto object-contain sm:h-16" />}
        </div>

        <div className="mt-4 grid grid-cols-7 gap-1.5 text-center text-[11px] font-bold text-coffee-ink/70">
          {WEEKDAYS.map((name, i) => (
            <span key={i}>{name}</span>
          ))}
        </div>
        <div data-month="" className="mt-1.5 grid grid-cols-7 gap-1.5">
          {Array.from({ length: leading }, (_, i) => (
            <span key={`blank-${i}`} />
          ))}
          {Array.from({ length: daysInMonth }, (_, i) => {
            const day = i + 1
            const key = dateKey(year, month, day)
            const line = lines.get(key)
            const count = line ? splitThings(line).length : 0
            const isToday = key === todayKey
            const isSelected = key === selected
            const isFuture = key > todayKey
            return (
              <button
                key={key} // by date, so the ring on today never fades out over another month
                type="button"
                onClick={() => pick(day)}
                aria-pressed={isSelected}
                data-date={key}
                aria-label={`${monthName.format(view)} ${day}${line ? `: ${line}` : ''}`}
                title={line || undefined}
                className={`flex aspect-square items-center justify-center rounded-lg text-sm tabular-nums transition hover:brightness-110 active:scale-95 motion-reduce:active:scale-100 ${
                  count ? ROASTS[Math.min(count, ROASTS.length) - 1] : isFuture ? 'bg-white/10 text-coffee-ink/50' : 'bg-white/25'
                } ${isSelected ? 'ring-2 ring-coffee-ink ring-offset-2 ring-offset-coffee-tan' : isToday ? 'ring-2 ring-coffee-cream' : ''}`}
              >
                {day}
              </button>
            )
          })}
        </div>

        {diary.error && !diary.data && (
          <p className="mt-3 text-sm">
            Could not load the diary.{' '}
            <button onClick={diary.reload} className="underline">
              Try again
            </button>
          </p>
        )}

        {selected ? (
          <DayNote
            key={selected}
            date={selected}
            saved={lines.get(selected) ?? ''}
            draft={drafts[selected]}
            ready={Boolean(diary.data)}
            focus={focusNote}
            reveal={revealNote}
            onDraft={(date, text) =>
              setDrafts((all) => {
                const next = { ...all, [date]: text }
                if (text === (lines.get(date) ?? '')) delete next[date]
                return next
              })
            }
            onSave={save}
          />
        ) : (
          <p className="fade-in mt-4 text-center text-sm text-coffee-ink/75">Tap a day to write what you did.</p>
        )}

        <div data-month="" className="mt-6">
          <h3 className="font-display text-xl italic">what you did in {monthName.format(view).toLowerCase()}</h3>
          {things.length === 0 ? (
            <p className="mt-2 text-sm text-coffee-ink/75">Nothing noted yet. Pick a day and jot down what you did.</p>
          ) : (
            <ul className="mt-2.5 space-y-1.5">
              {things.map((thing) => (
                <li
                  key={thing.key}
                  className={`flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl bg-coffee-cream/60 px-3 py-2 ${known && !known.has(thing.key) ? 'rise-in' : ''}`}
                >
                  <span className="font-medium break-words">{thing.label}</span>
                  <span
                    key={thing.count}
                    className={`text-sm font-semibold text-coffee-deep tabular-nums ${known?.has(thing.key) && known.get(thing.key) !== thing.count ? 'swap-in' : ''}`}
                  >
                    x{thing.count}
                  </span>
                  <span className="ml-auto flex flex-wrap gap-1">
                    {thing.days.map((day) => (
                      <button
                        key={day}
                        type="button"
                        onClick={() => pick(day)}
                        title={`${monthName.format(view)} ${day}`}
                        className="min-w-6 rounded-full bg-coffee-tan px-1.5 text-xs tabular-nums hover:bg-coffee-mid hover:text-coffee-cream"
                      >
                        {day}
                      </button>
                    ))}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
      <img src={cloud2} alt="" aria-hidden="true" className="calendar-cloud is-bottom-right" />
    </div>
  )
}
