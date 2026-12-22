import { ArrowRight } from 'lucide-react'
import { Link, Navigate } from 'react-router-dom'
import Hero from '../components/Hero'
import { ErrorMessage, Loading } from '../components/ui'
import { APP_NAME } from '../config'
import { useAuth } from '../context/AuthContext'
import { heroButton } from '../lib/hero'

const ENTRIES = [
  { title: 'A quiet place to write', text: 'Chapters save themselves as you type, with focus mode and word counts that understand Thai.' },
  { title: 'Nothing gets lost', text: 'Every chapter keeps its version history, and deleted work waits 30 days in the Trash.' },
  { title: 'Know your cast', text: 'Character profiles with your own fields, and a map of how everyone is connected.' },
  { title: 'Plan around the story', text: 'Notes for each novel and for everything else, next to the chapters they belong to.' },
]

// Signed-in writers (and everyone while sign-in is off) get the same opening
// scene on top of their Home page instead, so this page is for visitors only.
export default function Landing() {
  const { user, loading, error, retry } = useAuth()
  if (loading) return <Loading />
  // Without an answer from the server nobody knows yet whether this is a visitor.
  if (error)
    return (
      <div className="mx-auto max-w-md px-4 py-16">
        <ErrorMessage message={error} onRetry={retry} />
      </div>
    )
  if (user) return <Navigate to="/home" replace />

  const start = { to: '/signup', label: 'Start writing' }

  return (
    <div>
      <Hero
        actions={
          <>
            <Link to="/signin" className="rounded px-3 py-2 hover:bg-cream/10">
              Sign in
            </Link>
            <Link to={start.to} className={heroButton}>
              {start.label} <ArrowRight size={13} />
            </Link>
          </>
        }
      />

      <main className="relative mx-auto grid max-w-6xl gap-12 px-5 pt-10 pb-20 sm:pt-14 sm:pb-28 lg:grid-cols-[1.1fr_1fr] lg:gap-16">
        <div className="lg:py-10">
          <p className="label">Logbook · Entry_002</p>
          <h2 className="mt-5 font-display text-5xl leading-[0.92] font-medium uppercase sm:text-7xl">
            Write the whole novel in one place.
          </h2>
          <p className="mt-6 max-w-md text-lg text-muted">
            Chapters, characters, relationships and notes, kept together and saved as you go.
          </p>
          <div className="mt-9 flex flex-wrap gap-3">
            <Link to={start.to} className="btn btn-primary px-5 py-2.5 text-base">
              {start.label} <ArrowRight size={16} />
            </Link>
            <Link to="/signin" className="btn btn-secondary px-5 py-2.5 text-base">
              I have an account
            </Link>
          </div>
        </div>

        <ol className="bg-mint/55 px-6 py-4 sm:px-10">
          {ENTRIES.map((entry, i) => (
            <li key={entry.title} className="border-b border-ink/15 py-6 last:border-0">
              <p className="font-mono text-xs tracking-[0.14em] text-ink/60 uppercase">Entry_0{i + 1}</p>
              <h3 className="mt-2 font-display text-2xl font-medium">{entry.title}</h3>
              <p className="mt-1.5 text-ink/75">{entry.text}</p>
            </li>
          ))}
        </ol>
      </main>

      <footer className="mx-auto flex max-w-6xl justify-between gap-4 px-5 pb-10 font-mono text-xs tracking-[0.14em] text-muted uppercase">
        <span>{APP_NAME}</span>
        <span>Saved as you write</span>
      </footer>
    </div>
  )
}
