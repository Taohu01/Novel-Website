import { useEffect, useLayoutEffect, useRef } from 'react'

// Shared helpers for the transitions in index.css ("Motion" section). Timing lives there, as CSS variables.

export const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

// Restart a one-shot CSS animation without remounting anything: [data-play="name"] carries the animation.
// React never writes this attribute, so a re-render in the middle does not cut the animation short.
export function replay(el, name) {
  if (!el) return
  el.removeAttribute('data-play')
  void el.offsetWidth
  el.setAttribute('data-play', name)
}

// A marker that slides to the active link of a nav (the link with aria-current="page").
// Put navRef on the nav (position: relative) and pillRef on an absolutely placed element inside it;
// the position arrives as --pill-x/y/w/h. It snaps on first paint and on resize, and slides otherwise.
export function useSlidingIndicator(routeKey, ready = true) {
  const navRef = useRef(null)
  const pillRef = useRef(null)
  const placed = useRef('')

  function place(slide) {
    const nav = navRef.current
    const pill = pillRef.current
    if (!nav || !pill) return
    const active = nav.querySelector('[aria-current="page"]')
    if (!active) {
      pill.style.opacity = '0'
      placed.current = ''
      return
    }
    // Measured to the sub-pixel, so the marker sits exactly on the link.
    const from = nav.getBoundingClientRect()
    const to = active.getBoundingClientRect()
    const box = [to.left - from.left + nav.scrollLeft - nav.clientLeft, to.top - from.top + nav.scrollTop - nav.clientTop, to.width, to.height].map(
      (n) => `${Math.round(n * 100) / 100}px`,
    )
    // A resize that did not move the link (a scrollbar coming or going with the new page) must not cut a slide short.
    if (box.join() === placed.current) return
    const snap = !slide || !placed.current
    if (snap) pill.style.transition = 'none'
    ;['--pill-x', '--pill-y', '--pill-w', '--pill-h'].forEach((name, i) => pill.style.setProperty(name, box[i]))
    pill.style.opacity = '1'
    if (snap) {
      void pill.offsetWidth
      pill.style.transition = ''
    }
    placed.current = box.join()
  }

  useLayoutEffect(() => {
    if (ready) place(true)
  }, [routeKey, ready])

  // Labels appear at wider screens and web fonts load late: both move the links without a route change.
  useEffect(() => {
    const nav = navRef.current
    if (!ready || !nav) return
    const observer = new ResizeObserver(() => place(false))
    observer.observe(nav)
    for (const link of nav.querySelectorAll('a')) observer.observe(link)
    return () => observer.disconnect()
  }, [ready])

  return { navRef, pillRef }
}
