import { useEffect, useRef } from 'react'
import icarus from '../assets/landing/icarus.png'
import sky from '../assets/landing/sky.jpg'
import { APP_NAME } from '../config'
import { cancelGlide, isGliding, prefersReducedMotion, scrollPastHero, scrollToHeroStart } from '../lib/hero'
import MusicToggle from './MusicToggle'

// The title is two lines. On scroll the first line slides left and the second
// slides right (speed = how far, in viewport widths). Each line mixes a big
// capital word with a smaller italic phrase, poster style.
const ROWS = [
  { side: 'left', speed: 64, words: [['line', 'The tale of the'], ['big', 'Stars']] },
  { side: 'right', speed: 64, words: [['big', 'Lost'], ['line', 'in the ink of solitude.']] },
]

// The last stretch of the scene is almost blank parchment, so it is never shown
// for long: on the way down it glides on to the page content, on the way up it
// glides back to the start of the scene.
const AUTO_SCROLL_FROM = 0.75

// Wheel travel (px) needed at the studio's top edge to go back up to the scene, and how long
// a pause (ms) forgets the travel so far.
const UP_NEEDED = 400
const UP_IDLE_MS = 600

// Keys that scroll the page down.
const DOWN_KEYS = new Set(['ArrowDown', 'PageDown', 'End', ' '])
const isTyping = (el) => el?.closest?.('input, textarea, select, [contenteditable="true"]')

// Writes scroll progress through the hero (0 → 1) into the --p CSS variable.
// All movement is done in CSS from that one number, so React never re-renders on scroll.
function useHeroProgress() {
  const runway = useRef(null)
  const stage = useRef(null)
  const altitude = useRef(null)
  useEffect(() => {
    if (prefersReducedMotion()) return
    let frame = 0
    let lastY = window.scrollY
    let autoScrolled = false // the blank-stretch scroll has been started
    const update = () => {
      frame = 0
      if (!runway.current || !stage.current) return
      const rect = runway.current.getBoundingClientRect()
      const span = rect.height - window.innerHeight
      const p = span > 0 ? Math.min(1, Math.max(0, -rect.top / span)) : 0
      stage.current.style.setProperty('--p', p.toFixed(4))
      if (altitude.current) altitude.current.textContent = String(Math.round(p * 1200)).padStart(4, '0')

      const y = window.scrollY
      const goingDown = y > lastY
      const goingUp = y < lastY
      lastY = y
      // In the blank stretch: the scene has faded, but the page content has not reached the top yet.
      const inBlank = p >= AUTO_SCROLL_FROM && rect.bottom > 1
      if (!inBlank) autoScrolled = false // arrived (or the reader moved on): allow it again
      if (inBlank && !autoScrolled && !isGliding() && (goingDown || goingUp)) {
        autoScrolled = true
        if (goingDown) scrollPastHero()
        else scrollToHeroStart()
      }
    }

    // One scroll down anywhere in the scene plays the whole thing: the page glides
    // to the studio by itself (slow, then faster). Input is held while it glides.
    const inScene = () => runway.current && runway.current.getBoundingClientRect().bottom > 1
    const glideDown = (event) => {
      event.preventDefault()
      if (!isGliding()) scrollPastHero()
    }
    // At the top edge of the studio, going back up to the scene takes a deliberate scroll
    // (UP_NEEDED of wheel travel, 4 notches of a mouse wheel), so reading on and scrolling
    // up by accident does not throw the reader back to the start.
    let upTravel = 0
    let lastUp = 0
    const guardUp = (event) => {
      if (!runway.current) return
      const rect = runway.current.getBoundingClientRect()
      if (rect.bottom > 1) return // still inside the scene
      const edge = rect.bottom + window.scrollY
      if (window.scrollY - edge > 1) {
        // Below the edge: scroll normally, but stop at the edge instead of crossing it.
        upTravel = 0
        if (window.scrollY + event.deltaY < edge) {
          event.preventDefault()
          window.scrollTo(0, edge)
        }
        return
      }
      if (event.timeStamp - lastUp > UP_IDLE_MS) upTravel = 0
      lastUp = event.timeStamp
      upTravel += Math.abs(event.deltaY) * (event.deltaMode === 1 ? 40 : event.deltaMode === 2 ? window.innerHeight : 1)
      if (upTravel < UP_NEEDED) event.preventDefault()
      else upTravel = 0
    }
    const onWheel = (event) => {
      if (isGliding()) event.preventDefault()
      else if (event.deltaY > 0 && inScene()) glideDown(event)
      else if (event.deltaY < 0) guardUp(event)
    }
    const onKey = (event) => {
      if (!DOWN_KEYS.has(event.key) || (event.key === ' ' && event.shiftKey) || isTyping(event.target)) return
      if (isGliding()) event.preventDefault()
      else if (inScene()) glideDown(event)
    }
    let touchY = null
    const onTouchStart = (event) => {
      touchY = event.touches[0].clientY
    }
    const onTouchMove = (event) => {
      if (isGliding()) return event.preventDefault()
      // finger moving up = page scrolling down
      if (touchY !== null && touchY - event.touches[0].clientY > 8 && inScene()) {
        touchY = null
        glideDown(event)
      }
    }
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update)
    }
    update()
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    window.addEventListener('wheel', onWheel, { passive: false })
    window.addEventListener('keydown', onKey)
    window.addEventListener('touchstart', onTouchStart, { passive: true })
    window.addEventListener('touchmove', onTouchMove, { passive: false })
    return () => {
      cancelGlide()
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      window.removeEventListener('wheel', onWheel)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('touchstart', onTouchStart)
      window.removeEventListener('touchmove', onTouchMove)
    }
  }, [])
  return { runway, stage, altitude }
}

// Full-screen opening scene: Icarus rises, the title parts, the sky sinks,
// then it fades to parchment where the page continues.
// The name sits in the top-left corner; the theme song and `actions` in the top-right.
export default function Hero({ actions }) {
  const { runway, stage, altitude } = useHeroProgress()

  return (
    <section ref={runway} className="hero-runway relative">
      <div ref={stage} className="hero-stage sticky top-0 h-dvh overflow-hidden">
        <img src={sky} alt="" className="hero-sky" />
        <div className="hero-shade" />
        <img src={icarus} alt="" className="hero-icarus" />

        <h1 className="hero-title" aria-label="The tale of the stars lost in the ink of solitude.">
          {ROWS.map((row, i) => (
            <span key={i} aria-hidden="true" className={`hero-row is-${row.side}`} style={{ '--k': row.speed }}>
              {row.words.map(([kind, text]) => (
                <span key={text} className={`hero-word is-${kind}`}>
                  {text}
                </span>
              ))}
            </span>
          ))}
        </h1>

        <div className="hero-hud">
          <div className="absolute top-5 left-5 sm:top-7 sm:left-8">
            <p className="hero-brand">{APP_NAME}</p>
            <p className="mt-2 opacity-60">Entry_001 · The fall</p>
          </div>
          <nav className="absolute top-4 right-4 flex flex-col-reverse items-end gap-2 sm:top-6 sm:right-7 sm:flex-row sm:items-center sm:gap-3">
            <MusicToggle tone="scene" />
            <span className="flex items-center gap-1">{actions}</span>
          </nav>
          <p className="hero-hint absolute bottom-6 left-5 sm:left-8">Scroll to rise ↓</p>
          <p className="absolute right-5 bottom-6 text-right sm:right-8">
            <span className="opacity-60">Altitude</span>
            <br />
            <span ref={altitude}>0000</span> m
          </p>
        </div>

        <div className="hero-veil" />
      </div>
    </section>
  )
}
