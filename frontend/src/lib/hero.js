import { playFog } from './fog'

export const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

// How long the glide from the opening scene down to the page content takes.
export const GLIDE_MS = 1750

// Starts slow and speeds up.
const easeIn = (t) => t * t * t

let gliding = false
let glideFrame = 0
export const isGliding = () => gliding

// Stops a glide that is under way (the scene it belonged to is gone).
export function cancelGlide() {
  cancelAnimationFrame(glideFrame)
  gliding = false
}

// Scrolls the window to `top` over `duration` ms with an ease-in curve.
// Our own animation (not the browser's smooth scroll) so the timing and curve are exact.
export function glideTo(top, duration = GLIDE_MS) {
  const from = window.scrollY
  const distance = top - from
  if (prefersReducedMotion() || Math.abs(distance) < 2) {
    window.scrollTo(0, top)
    return
  }
  gliding = true
  const start = performance.now()
  const step = (now) => {
    const t = Math.min(1, (now - start) / duration)
    window.scrollTo(0, from + distance * easeIn(t))
    if (t < 1) glideFrame = requestAnimationFrame(step)
    else gliding = false
  }
  glideFrame = requestAnimationFrame(step)
}

const runwayEl = () => document.querySelector('.hero-runway')

// Glides to just below the opening scene, where the page content starts.
export function scrollPastHero() {
  const runway = runwayEl()
  if (!runway) return
  playFog({ ms: GLIDE_MS + 350, kind: 'glide' }) // fog builds as the page glides, and clears on arrival
  glideTo(runway.getBoundingClientRect().bottom + window.scrollY)
}

// Scrolls back to the start of the opening scene.
export function scrollToHeroStart() {
  const runway = runwayEl()
  if (!runway) return
  playFog({ ms: 1300 })
  window.scrollTo({ top: runway.getBoundingClientRect().top + window.scrollY, behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
}

// Style for buttons and links in the scene's top-right corner.
export const heroButton = 'inline-flex items-center gap-1.5 rounded border uppercase border-cream/40 px-3 py-2 hover:bg-cream/10'
