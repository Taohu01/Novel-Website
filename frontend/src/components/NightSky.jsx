import { useEffect } from 'react'
import { CONSTELLATIONS, project } from '../lib/constellations'

// Over the last stretch of Home the page turns to night and real constellations come out.
// Progress is written to `--night` on <html> (0 = day, 1 = full night); `--night-step` is 0 or 1
// and tells text sitting on the background (`.on-sky`, `.sky-halo`) which colours to use.
const FIGURES = CONSTELLATIONS.map((c) => ({ ...c, points: project(c) }))

// How far from the bottom (in screens) the night starts to fall.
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
      const left = root.scrollHeight - (window.scrollY + window.innerHeight)
      const t = Math.min(1, Math.max(0, 1 - left / (window.innerHeight * FADE_SCREENS)))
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
    return () => {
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
