import { ArrowRight, BookOpen, CalendarDays, ChevronLeft, ChevronRight, Feather, Flame, Plus, Sparkles, TrendingUp } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import cloud1 from '../assets/studio/cloud-1.png'
import cloud2 from '../assets/studio/cloud-2.png'
import whaleLilies from '../assets/studio/whale-3.webp'
import { EmptyState, ErrorMessage, Loading } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { colorFor, formatNumber, formatWords, plural, timeAgo } from '../lib/format'
import { useApi } from '../lib/useApi'

// Personal targets (fixed for now).
const DAILY_GOAL = 500
const MONTH_GOAL = 20000

// Levels are earned by words written over all time.
const LEVELS = [
  { name: 'Inkwell', at: 0 },
  { name: 'Quill', at: 500 },
  { name: 'Notebook', at: 2000 },
  { name: 'Manuscript', at: 5000 },
  { name: 'Chapterbook', at: 10000 },
  { name: 'Bookbinder', at: 25000 },
  { name: 'Storyteller', at: 50000 },
  { name: 'Lorekeeper', at: 100000 },
]

// Placeholder spines for books not written yet.
const GHOST_SPINES = ['an idea for later', 'the sequel, maybe', 'someday…']

const monthName = new Intl.DateTimeFormat('en', { month: 'long' })

function greeting() {
  const hour = new Date().getHours()
  if (hour < 12) return 'Good morning'
  if (hour < 18) return 'Good afternoon'
  return 'Good evening'
}

export default function Dashboard() {
  const { user } = useAuth()
  const stats = useApi('/stats')

  if (stats.loading && !stats.data) return <Loading />
  if (stats.error && !stats.data) return <ErrorMessage message={stats.error} onRetry={stats.reload} />

  const s = stats.data
  return (
    <div className="space-y-16 pb-10">
      <div className="space-y-8">
        <div>
          <h1 className="on-sky font-serif text-2xl font-semibold sm:text-3xl">
            {greeting()}, {user.name}
          </h1>
          <p className="on-sky-muted mt-1 text-sm">{s.today > 0 ? `${formatWords(s.today)} written today. Keep going.` : 'Nothing written yet today.'}</p>
        </div>

        {s.novelCount === 0 && (
          <EmptyState
            icon={BookOpen}
            title="Start your first novel"
            action={
              <Link to="/novels?new=1" className="btn btn-primary">
                <Plus size={16} /> New novel
              </Link>
            }
          >
            Give it a working title. You can change everything later.
          </EmptyState>
        )}
      </div>

      <WritingDesk s={s} />
      <Bookshelf novels={s.novels} />
      <BackToThePage chapters={s.recentChapters.slice(0, 4)} />
    </div>
  )
}

function SectionHeading({ label, title, children }) {
  return (
    <div className="text-center">
      <p className="label on-sky-muted">{label}</p>
      <h2 className="on-sky mt-2 font-display text-3xl font-medium sm:text-4xl">{title}</h2>
      {children && <p className="on-sky-muted mt-2 font-serif italic">{children}</p>}
    </div>
  )
}

function CardTitle({ icon: Icon, children }) {
  return (
    <p className="flex items-center gap-2 text-sm font-medium">
      <span className="flex size-7 items-center justify-center rounded-md bg-accent-soft text-accent">
        <Icon size={15} />
      </span>
      {children}
    </p>
  )
}

function Bar({ value, label }) {
  const pct = Math.min(100, Math.round(value * 100))
  return (
    <div role="progressbar" aria-label={label} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} className="h-2 overflow-hidden rounded-full bg-line">
      <div className="h-full rounded-full bg-accent transition-[width] duration-700" style={{ width: `${pct}%` }} />
    </div>
  )
}

/* ---------- Writing desk ---------- */

function WritingDesk({ s }) {
  const last = s.recentChapters[0]
  return (
    <section className="space-y-6">
      <SectionHeading label="Writing desk" title="Today at your desk">
        Small steps, every day.
      </SectionHeading>
      <div className="grid gap-4 lg:grid-cols-4">
        <MonthSprint words={s.monthWords} />

        <div className="card flex flex-col p-5 lg:col-span-2">
          <CardTitle icon={BookOpen}>Last written</CardTitle>
          {last ? (
            <>
              <blockquote className="mt-4 rounded-lg border border-line bg-paper/60 p-3 font-serif text-lg leading-snug">
                <p className="line-clamp-2">“{last.excerpt || 'An empty page, waiting.'}”</p>
              </blockquote>
              <div className="mt-auto flex items-end justify-between gap-3 pt-4">
                <p className="min-w-0 text-xs text-muted">
                  <span className="font-medium text-ink">{last.novelTitle}</span> · {last.title}
                  <br />
                  Edited {timeAgo(last.updatedAt)}
                </p>
                <Link to={`/novels/${last.novelId}/chapters/${last.id}`} className="btn btn-secondary">
                  Continue writing <ArrowRight size={15} />
                </Link>
              </div>
            </>
          ) : (
            <p className="mt-4 text-sm text-muted">Your latest chapter will wait for you here.</p>
          )}
        </div>

        <div className="card p-5">
          <CardTitle icon={Flame}>Day streak</CardTitle>
          <p className="mt-4 font-display text-5xl font-medium tabular-nums">{formatNumber(s.streak)}</p>
          <p className="mt-1 text-sm text-muted">{s.streak === 1 ? 'day in a row' : 'days in a row'}</p>
          <div className="mt-4 space-y-1.5">
            <Bar value={s.today / DAILY_GOAL} label="Today's goal" />
            <p className="text-xs text-muted">
              {formatNumber(s.today)} / {formatNumber(DAILY_GOAL)} words today
            </p>
          </div>
        </div>

        <div className="card p-5">
          <CardTitle icon={Feather}>On the page</CardTitle>
          <p className="mt-4 font-display text-5xl font-medium tabular-nums">{formatNumber(s.totalWords)}</p>
          <p className="mt-1 text-sm text-muted">words in your novels</p>
          <p className="mt-4 text-xs text-muted">
            {plural(s.novelCount, 'novel')} · {plural(s.chapterCount, 'chapter')}
          </p>
        </div>

        <Level words={s.lifetimeWords} />
        <Activity history={s.history} />
        <WritingCalendar days={s.writtenDays ?? s.history} />
      </div>
    </section>
  )
}

function thisMonth() {
  const now = new Date()
  return {
    month: monthName.format(now),
    daysLeft: new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate() - now.getDate(),
  }
}

function MonthSprint({ words }) {
  const { month, daysLeft } = thisMonth()
  return (
    <div className="card grid overflow-hidden md:grid-cols-[1.3fr_1fr] lg:col-span-4">
      <div className="p-5 sm:p-6">
        <p className="label flex items-center gap-1.5">
          <Sparkles size={13} /> Month sprint · {month}
        </p>
        <h3 className="mt-3 font-display text-3xl font-medium">The {month} sprint</h3>
        <p className="mt-1 font-serif text-muted italic">{formatNumber(MONTH_GOAL)} words before the month is out. Every word you add counts.</p>
        <p className="mt-3 text-sm text-muted">{daysLeft === 0 ? 'Last day of the month' : `${plural(daysLeft, 'day')} left`}</p>
      </div>
      <div className="flex flex-col justify-center gap-2 border-t border-line bg-mint/35 p-5 sm:p-6 md:border-t-0 md:border-l">
        <p className="label">This month</p>
        <p>
          <span className="font-display text-4xl font-medium tabular-nums">{formatNumber(words)}</span>
          <span className="text-muted"> / {formatNumber(MONTH_GOAL)} words</span>
        </p>
        <Bar value={words / MONTH_GOAL} label="Month sprint progress" />
        <p className="text-xs text-muted">{Math.min(100, Math.round((words / MONTH_GOAL) * 100))}% of your goal</p>
      </div>
    </div>
  )
}

function Level({ words }) {
  const index = LEVELS.findLastIndex((l) => words >= l.at)
  const level = LEVELS[index]
  const next = LEVELS[index + 1]
  const progress = next ? (words - level.at) / (next.at - level.at) : 1
  return (
    <div className="card p-5 lg:col-span-2">
      <CardTitle icon={TrendingUp}>Level</CardTitle>
      <div className="mt-4 flex items-center gap-3 rounded-lg border border-line bg-paper/60 p-3">
        <span className="flex size-10 items-center justify-center rounded-md border border-line bg-surface font-display text-xl">{index + 1}</span>
        <div>
          <p className="font-medium">{level.name}</p>
          <p className="text-xs text-muted">{formatWords(words)} written in total</p>
        </div>
      </div>
      <div className="mt-4 space-y-1.5">
        <Bar value={progress} label="Progress to the next level" />
        <p className="text-xs text-muted">
          {next ? (
            <>
              <span className="font-medium text-ink">{formatNumber(next.at - words)} words</span> to {next.name}
            </>
          ) : (
            'Highest level reached.'
          )}
        </p>
      </div>
    </div>
  )
}

// Words added per day over the last 30 days.
function Activity({ history }) {
  const max = Math.max(...history.map((d) => d.words), 1)
  const total = history.reduce((sum, d) => sum + d.words, 0)
  const activeDays = history.filter((d) => d.words > 0).length
  const fmt = new Intl.DateTimeFormat('en', { day: 'numeric', month: 'short' })

  return (
    <div className="card p-5 lg:col-span-2">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-sm font-medium">Last 30 days</p>
        <p className="text-xs text-muted">
          {formatWords(total)} on {plural(activeDays, 'day')}
        </p>
      </div>
      <div role="img" aria-label={`Words written per day for the last 30 days, ${formatWords(total)} in total`} className="mt-4 flex h-24 items-end gap-[3px]">
        {history.map((d) => (
          <div
            key={d.date}
            title={`${fmt.format(new Date(d.date))}: ${formatWords(d.words)}`}
            className={`flex-1 rounded-t-sm ${d.words ? 'bg-accent' : 'bg-line'}`}
            style={{
              height: d.words ? `${Math.max(8, (d.words / max) * 100)}%` : '4px',
            }}
          />
        ))}
      </div>
      <div className="mt-1.5 flex justify-between text-xs text-faint">
        <span>{fmt.format(new Date(history[0].date))}</span>
        <span>Today</span>
      </div>
    </div>
  )
}

// The calendar, one month at a time, in the style of a wall-calendar poster: a sea-blue month
// title with a sticker beside it, green Sundays. A day with writing gets a blue disc, darker the
// closer the day came to the daily goal.
const STICKER_FILES = import.meta.glob('../assets/calendar/*.png', { eager: true, import: 'default' })
const MONTH_STICKERS = ['jellyfish', 'shell-conch', 'shark', 'manta', 'starfish', 'scallop', 'whale-small', 'coral', 'pearl-shell', 'spiral', 'whale-shark', 'fish-blue']
const WEEKDAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT']
const DISCS = [
  { from: 1, className: 'bg-poster-blue text-white' },
  { from: 0.5, className: 'bg-poster-blue/60 text-white' },
  { from: 0, className: 'bg-poster-blue/25 text-ink' },
]
const currentDate = () => new Date()

function WritingCalendar({ days }) {
  const [offset, setOffset] = useState(0) // months away from the current one
  const today = currentDate()
  const view = new Date(today.getFullYear(), today.getMonth() + offset, 1)
  const year = view.getFullYear()
  const month = view.getMonth()
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const leading = view.getDay() // blank cells before the 1st, weeks start on Sunday
  const wordsByDate = new Map(days.map((d) => [d.date, d.words]))
  const dateOf = (day) => `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
  const cells = Array.from({ length: daysInMonth }, (_, i) => ({ day: i + 1, words: wordsByDate.get(dateOf(i + 1)) ?? 0 }))
  const writtenDays = cells.filter((c) => c.words > 0).length
  const monthWords = cells.reduce((sum, c) => sum + c.words, 0)
  const isFuture = (day) => offset > 0 || (offset === 0 && day > today.getDate())
  const sticker = STICKER_FILES[`../assets/calendar/${MONTH_STICKERS[month]}.png`]

  return (
    <div data-night-from className="relative mx-auto w-full max-w-[34rem] lg:col-span-4">
      <img src={cloud1} alt="" aria-hidden="true" className="calendar-cloud is-top-left" />
      {/* The extra top padding keeps the heading clear of the cloud on the corner. */}
      <div className="card relative p-5 pt-10 pb-10 sm:p-6 sm:pt-12 sm:pb-14">
        <div className="flex items-center justify-between gap-2">
          <CardTitle icon={CalendarDays}>Calendar</CardTitle>
          <div className="flex items-center gap-1">
            {offset !== 0 && (
              <button onClick={() => setOffset(0)} className="btn btn-secondary px-3 py-1 text-xs">
                Today
              </button>
            )}
            <button onClick={() => setOffset((o) => o - 1)} className="btn-icon" title="Previous month" aria-label="Previous month">
              <ChevronLeft size={18} />
            </button>
            <button onClick={() => setOffset((o) => o + 1)} className="btn-icon" title="Next month" aria-label="Next month">
              <ChevronRight size={18} />
            </button>
          </div>
        </div>

        <div className="mt-5 w-full">
          <div className="flex items-end justify-between gap-3">
            <div>
              <h3 className="text-3xl leading-none font-extrabold tracking-wide text-poster-blue uppercase sm:text-4xl">{monthName.format(view)}</h3>
              <p className="mt-2 text-xs text-muted">
                {year} · {plural(writtenDays, 'day')} written · {formatWords(monthWords)}
              </p>
            </div>
            {sticker && <img src={sticker} alt="" aria-hidden="true" className="h-14 w-auto object-contain sm:h-16" />}
          </div>

          <div className="mt-4 grid grid-cols-7 text-center text-[11px] font-bold tracking-wide">
            {WEEKDAYS.map((name, i) => (
              <span key={name} className={i === 0 ? 'text-poster-green' : 'text-poster-blue'}>
                {name}
              </span>
            ))}
          </div>
          <div role="img" aria-label={`${monthName.format(view)} ${year}: ${plural(writtenDays, 'day')} with writing`} className="mt-1 grid grid-cols-7 gap-y-1 text-center">
            {Array.from({ length: leading }, (_, i) => (
              <span key={`blank-${i}`} />
            ))}
            {cells.map(({ day, words }) => {
              const sunday = (leading + day - 1) % 7 === 0
              const disc = words > 0 ? DISCS.find((d) => words / DAILY_GOAL >= d.from) : null
              const isToday = offset === 0 && day === today.getDate()
              return (
                <span key={day} className="flex h-10 items-center justify-center">
                  <span
                    title={isFuture(day) ? undefined : `${monthName.format(view)} ${day}: ${formatWords(words)}`}
                    className={`flex size-8 items-center justify-center rounded-full text-sm tabular-nums ${
                      disc ? disc.className : isFuture(day) ? 'text-faint' : sunday ? 'text-poster-green' : 'text-muted'
                    } ${isToday ? 'ring-2 ring-ember ring-offset-2 ring-offset-surface' : ''}`}
                  >
                    {day}
                  </span>
                </span>
              )
            })}
          </div>
          <div className="mt-3 flex items-center gap-1.5 text-xs text-faint">
            <span>Less</span>
            <span className="size-3 rounded-full border border-line" />
            <span className="size-3 rounded-full bg-poster-blue/25" />
            <span className="size-3 rounded-full bg-poster-blue/60" />
            <span className="size-3 rounded-full bg-poster-blue" />
            <span>More · goal {formatNumber(DAILY_GOAL)} words</span>
          </div>
        </div>
      </div>
      <img src={cloud2} alt="" aria-hidden="true" className="calendar-cloud is-bottom-right" />
    </div>
  )
}

/* ---------- Bookshelf ---------- */

// Spines get thicker as a novel grows; height varies a little per title.
function spineSize(novel) {
  const width = 36 + Math.min(44, Math.sqrt(novel.wordCount) / 4)
  let hash = 0
  for (const ch of novel.title) hash = (hash * 31 + ch.codePointAt(0)) | 0
  return { width: Math.round(width), height: 196 + (Math.abs(hash) % 46) }
}

function Bookshelf({ novels }) {
  const latest = novels.reduce((a, b) => (!a || b.lastActivityAt > a.lastActivityAt ? b : a), null)
  const ghosts = GHOST_SPINES.slice(0, Math.max(1, 4 - novels.length))
  return (
    <section className="space-y-8">
      {/* The heading floats over the whale; a halo in the background colour around each letter keeps it readable. */}
      <div className="whale-heading sky-halo">
        <img src={whaleLilies} alt="" aria-hidden="true" className="whale-heading-art" />
        <SectionHeading label="Bookshelf" title="Your shelf">
          Each spine is one of your novels. It grows thicker as you write.
        </SectionHeading>
      </div>

      <div className="shelf">
        <div className="shelf-books">
          {novels.map((n) => {
            const { width, height } = spineSize(n)
            return (
              <Link
                key={n.id}
                to={`/novels/${n.id}`}
                className="spine"
                style={{ '--spine': colorFor(n.title), width, height }}
                title={`${n.title} · ${formatWords(n.wordCount)}`}
              >
                {n.id === latest?.id && <span className="spine-ribbon" aria-label="Worked on last" />}
                <span className="spine-title">{n.title}</span>
                {n.chapterCount > 0 && <span className="spine-count">{n.chapterCount}</span>}
              </Link>
            )
          })}
          <Link to="/novels?new=1" className="spine is-new" style={{ width: 44, height: 200 }}>
            <span className="spine-title">+ New novel</span>
          </Link>
          {ghosts.map((text, i) => (
            <span key={text} aria-hidden="true" className="spine is-ghost" style={{ width: 40, height: 170 + i * 22 }}>
              <span className="spine-title">{text}</span>
            </span>
          ))}
        </div>
        <div className="shelf-plank" />
      </div>

      <p className="on-sky-muted text-center text-sm">Click a spine to open the novel. The ribbon marks the one you worked on last.</p>
    </section>
  )
}

/* ---------- Back to the page ---------- */

function BackToThePage({ chapters }) {
  return (
    <section className="space-y-8">
      <SectionHeading label="Back to the page" title="Where you left off">
        Your latest chapters, one click from the editor.
      </SectionHeading>
      {chapters.length === 0 ? (
        <p className="on-sky-muted text-center text-sm">Chapters you write will show up here.</p>
      ) : (
        <ul className="grid gap-5 md:grid-cols-2">
          {chapters.map((c) => {
            const color = colorFor(c.novelTitle || '')
            return (
              <li key={c.id} className="ruled-card">
                <p className="text-xs font-semibold tracking-[0.12em] uppercase" style={{ color }}>
                  {c.novelTitle}
                </p>
                <h3 className="mt-1 font-display text-xl font-medium">{c.title}</h3>
                <p className="mt-1 line-clamp-2 font-serif text-sm leading-7 text-muted">{c.excerpt || 'An empty page, waiting.'}</p>
                <div className="mt-3 flex items-center justify-between gap-3">
                  <Link to={`/novels/${c.novelId}/chapters/${c.id}`} className="btn px-4 py-1.5 text-white hover:brightness-110" style={{ background: color }}>
                    Resume <ArrowRight size={14} />
                  </Link>
                  <span className="text-xs text-faint">
                    {formatWords(c.wordCount)} · {timeAgo(c.updatedAt)}
                  </span>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
