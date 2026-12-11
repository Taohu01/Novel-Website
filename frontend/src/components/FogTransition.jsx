import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { onFog, playFog } from '../lib/fog'

// Soft puffs of haze (plain gradients, no pictures) drifting across the screen, each on its own
// height, size and direction. Light ones brighten the fog, grey ones give it depth.
const PUFFS = ['is-a is-light', 'is-b is-grey', 'is-c is-light', 'is-d is-grey', 'is-e is-light', 'is-f is-grey']

// Page changes play the fog once the app has settled (the redirect right after opening the site does not).
const SETTLE_MS = 1500

export default function FogTransition() {
  const { pathname } = useLocation()
  const [run, setRun] = useState(null) // { id, ms, kind } while the fog is up
  const counter = useRef(0)
  const lastPath = useRef(pathname)

  useEffect(() => onFog(({ ms, kind }) => setRun({ id: ++counter.current, ms, kind })), [])

  useEffect(() => {
    if (lastPath.current === pathname) return
    lastPath.current = pathname
    if (performance.now() > SETTLE_MS) playFog()
  }, [pathname])

  if (!run) return null
  return (
    <div
      key={run.id}
      aria-hidden="true"
      className={`fog is-${run.kind}`}
      style={{ '--fog-ms': `${run.ms}ms` }}
      onAnimationEnd={(event) => {
        if (event.target === event.currentTarget) setRun(null)
      }}
    >
      <div className="fog-haze" />
      {PUFFS.map((puff) => (
        <div key={puff} className={`fog-puff ${puff}`} />
      ))}
    </div>
  )
}
