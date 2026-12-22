import { ArrowLeft, BookOpen, Network, Settings, StickyNote, Users } from 'lucide-react'
import { useLayoutEffect, useRef } from 'react'
import { Link, NavLink, Outlet, useLocation, useParams } from 'react-router-dom'
import { formatWords, plural } from '../lib/format'
import { replay, useSlidingIndicator } from '../lib/motion'
import { useApi } from '../lib/useApi'
import { ErrorMessage, Loading } from './ui'

const TABS = [
  { to: '', label: 'Chapters', icon: BookOpen, end: true },
  { to: 'characters', label: 'Characters', icon: Users },
  { to: 'relationships', label: 'Relationships', icon: Network },
  { to: 'notes', label: 'Notes', icon: StickyNote },
  { to: 'settings', label: 'Settings', icon: Settings },
]

// Header + tabs shared by every page inside one novel. Children get the novel
// through useOutletContext(): { novel, setNovel, reloadNovel }.
export default function NovelLayout() {
  const { novelId } = useParams()
  const novel = useApi(`/novels/${novelId}`)
  const { pathname } = useLocation()
  const ready = Boolean(novel.data)
  const { navRef, pillRef } = useSlidingIndicator(pathname, ready)
  const page = useRef(null)
  const tab = pathname.split('/')[3] ?? ''
  const shownTab = useRef(tab)

  // Changing tab brings the new page in quietly; opening the novel is already covered by the layout.
  useLayoutEffect(() => {
    if (shownTab.current !== tab) replay(page.current, 'page')
    shownTab.current = tab
  }, [tab])

  if (novel.loading && !novel.data) return <Loading />
  if (novel.error && !novel.data) return <ErrorMessage message={novel.error} onRetry={novel.reload} />

  const n = novel.data
  return (
    <div>
      <Link to="/novels" className="mb-3 inline-flex items-center gap-1 text-sm text-muted hover:text-ink">
        <ArrowLeft size={16} /> All novels
      </Link>
      <div className="mb-5 flex items-center gap-4">
        {n.coverUrl && <img src={n.coverUrl} alt="" className="h-16 w-12 shrink-0 rounded-md object-cover shadow-sm" />}
        <div className="min-w-0">
          <h1 className="truncate font-serif text-2xl font-semibold sm:text-3xl">{n.title}</h1>
          <p className="mt-0.5 text-sm text-muted">{[n.genre, plural(n.chapterCount, 'chapter'), formatWords(n.wordCount)].filter(Boolean).join(' · ')}</p>
        </div>
      </div>
      <nav aria-label="Novel" ref={navRef} className="relative mb-6 flex gap-1 overflow-x-auto border-b border-line">
        <span ref={pillRef} aria-hidden="true" className="tab-line" />
        {TABS.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={label}
            to={to}
            end={end}
            className={({ isActive }) =>
              `-mb-px flex items-center gap-1.5 border-b-2 px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors ${
                isActive ? 'border-transparent text-accent' : 'border-transparent text-muted hover:text-ink'
              }`
            }
          >
            <Icon size={16} />
            {label}
          </NavLink>
        ))}
      </nav>
      <div ref={page}>
        <Outlet context={{ novel: n, setNovel: novel.setData, reloadNovel: novel.reload }} />
      </div>
    </div>
  )
}
