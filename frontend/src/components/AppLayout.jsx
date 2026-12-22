import { ArrowDown, BookOpen, House, LogOut, StickyNote, Trash2 } from 'lucide-react'
import { useLayoutEffect, useRef } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { APP_NAME } from '../config'
import { useAuth } from '../context/AuthContext'
import { auth } from '../lib/auth'
import { heroButton, scrollPastHero } from '../lib/hero'
import { replay, useSlidingIndicator } from '../lib/motion'
import Hero from './Hero'
import MusicToggle from './MusicToggle'
import NightSky from './NightSky'
import StudioSky from './StudioSky'

const NAV = [
  { to: '/home', label: 'Home', icon: House },
  { to: '/novels', label: 'Novels', icon: BookOpen },
  { to: '/notes', label: 'Notes', icon: StickyNote },
  { to: '/trash', label: 'Trash', icon: Trash2 },
]

// The opening scene plays when the site is opened (or refreshed) on Home. Coming back to Home
// from another page skips it: the page opens at the studio, and the scene is still above it.
let cameFromOtherPage = false

export default function AppLayout() {
  const { user } = useAuth()
  const { pathname } = useLocation()
  const isHome = pathname === '/home'
  const { navRef, pillRef } = useSlidingIndicator(pathname)
  const page = useRef(null)
  // A novel's own pages (chapters, characters…) count as one place: its tabs do the moving there.
  const place = pathname.split('/').slice(1, 3).join('/')

  // Every page starts at the top (Home is tall, so the old position would carry over);
  // Home, when reached from another page, starts below the opening scene.
  useLayoutEffect(() => {
    const runway = document.querySelector('.hero-runway')
    const skipScene = isHome && cameFromOtherPage && runway
    window.scrollTo(0, skipScene ? runway.getBoundingClientRect().bottom + window.scrollY : 0)
    if (!isHome) cameFromOtherPage = true
  }, [pathname, isHome])

  useLayoutEffect(() => replay(page.current, 'page'), [place])

  return (
    <div className="min-h-dvh">
      {/* Home opens with the full-screen scene; the studio continues right below it. */}
      {isHome && (
        <Hero
          actions={
            <button onClick={scrollPastHero} className={heroButton}>
              Enter the studio <ArrowDown size={13} />
            </button>
          }
        />
      )}
      <header className="app-bar sticky top-0 z-30 border-b">
        <div className="flex h-14 items-center gap-2 px-4 sm:gap-6 sm:px-6 lg:px-8">
          <Link to="/home" className="on-sky shrink-0 font-serif text-lg font-semibold">
            {APP_NAME}
          </Link>
          <nav aria-label="Main" ref={navRef} className="relative flex min-w-0 flex-1 gap-0.5 overflow-x-auto">
            <span ref={pillRef} aria-hidden="true" className="nav-pill" />
            {NAV.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                title={label}
                className={({ isActive }) =>
                  `relative flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-medium transition-colors ${
                    isActive ? 'text-accent' : 'app-bar-link'
                  }`
                }
              >
                <Icon size={16} />
                <span className="hidden sm:inline">{label}</span>
              </NavLink>
            ))}
          </nav>
          <MusicToggle />
          {!user.openAccess && (
            <>
              <span className="on-sky-muted hidden max-w-48 truncate text-sm md:block">{user.email}</span>
              <button onClick={() => auth.signOut()} className="btn-icon on-sky-muted" title="Sign out" aria-label="Sign out">
                <LogOut size={18} />
              </button>
            </>
          )}
        </div>
      </header>
      {isHome && <NightSky />}
      <div className="relative">
        {isHome && <StudioSky />}
        {/* On Home, at least a screen tall so "Enter the studio" can bring the menu bar to the top. */}
        <main className={`relative z-10 mx-auto max-w-6xl px-4 py-6 sm:py-8 ${isHome ? 'min-h-[calc(100dvh-3.5rem)]' : ''}`}>
          <div ref={page}>
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  )
}
