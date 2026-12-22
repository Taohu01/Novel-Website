import { useEffect } from 'react'
import { CONSTELLATIONS, project } from '../lib/constellations'

// Down the page, from the middle of the "Last 30 days" card (marked `data-night-from`), Home turns to night
// and real constellations come out.
// Progress is written to `--night` on <html> (0 = day, 1 = full night); `--night-step` is 0 or 1
// and tells text sitting on the background (`.on-sky`, `.sky-halo`) which colours to use.
const FIGURES = CONSTELLATIONS.map((c) => ({ ...c, points: project(c) }))

// How many screens of scrolling it takes to go from day to full night.
const FADE_SCREENS = 0.7

// Faint scattered stars from a fixed seed, so the sky looks the same on every visit.
const DUST = (() => {
  let seed = 7
  const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  return Array.from({ length: 230 }, () => ({ x: next() * 1600, y: next() * 900, r: 0.35 + next() * 0.8, o: 0.25 + next() * 0.55, t: next() }))
})()

// Brighter stars (smaller magnitude) are drawn larger.
const radius = (mag) => Math.max(1, 3.6 - mag * 0.62)

export default function NightSky() {
  useEffect(() => {
    const root = document.documentElement
    let frame = 0
    function measure() {
      frame = 0
      const fade = window.innerHeight * FADE_SCREENS
      // Night falls over the last stretch of the page...
      const left = root.scrollHeight - (window.scrollY + window.innerHeight)
      let progress = 1 - left / fade
      // ...but starts earlier: once the middle of the screen passes the middle of the marked element.
      const marker = document.querySelector('[data-night-from]')
      if (marker) {
        const rect = marker.getBoundingClientRect()
        progress = Math.max(progress, (window.innerHeight / 2 - (rect.top + rect.height / 2)) / fade)
      }
      const t = Math.min(1, Math.max(0, progress))
      const night = t * t * (3 - 2 * t)
      root.style.setProperty('--night', night.toFixed(3))
      // Text flips from dark to light in one step: a half-way grey would be unreadable.
      root.style.setProperty('--night-step', night >= 0.45 ? '1' : '0')
    }
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(measure)
    }
    measure()
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    // The page grows when its data arrives; measure again then, not only on scroll.
    const resizeObserver = new ResizeObserver(schedule)
    resizeObserver.observe(document.body)
    return () => {
      resizeObserver.disconnect()
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      root.style.removeProperty('--night')
      root.style.removeProperty('--night-step')
    }
  }, [])

  return (
    <div aria-hidden="true" className="night-sky">
      <svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" className="size-full">
        {DUST.map((s, i) => (
          <circle
            key={i}
            cx={s.x}
            cy={s.y}
            r={s.r}
            opacity={s.o}
            className={s.t > 0.8 ? 'night-twinkle' : undefined}
            style={{ animationDelay: `${(s.t * 6).toFixed(2)}s` }}
          />
        ))}
        {FIGURES.map((c) => (
          <g key={c.name}>
            {c.lines.map(([a, b]) => (
              <line key={`${a}-${b}`} x1={c.points[a].x} y1={c.points[a].y} x2={c.points[b].x} y2={c.points[b].y} className="night-line" />
            ))}
            {c.points.map((p) => (
              <g key={p.name}>
                {p.mag < 1.5 && <circle cx={p.x} cy={p.y} r={radius(p.mag) * 3.2} className="night-glow" />}
                <circle cx={p.x} cy={p.y} r={radius(p.mag)} className="night-star" />
              </g>
            ))}
            <text x={c.at[0]} y={Math.max(...c.points.map((p) => p.y)) + 30} className="night-name">
              {c.name}
            </text>
          </g>
        ))}
      </svg>
    </div>
  )
}
