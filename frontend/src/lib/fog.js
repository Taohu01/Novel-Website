// A bank of fog that sweeps over the screen and clears again, like flying through cloud.
// <FogTransition /> listens; anything can ask for it with playFog().
let show = null

export function onFog(listener) {
  show = listener
  return () => {
    if (show === listener) show = null
  }
}

// kind 'nav': the fog closes in fast (a page change); 'glide': it builds over a long scroll.
export function playFog({ ms = 1500, kind = 'nav' } = {}) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  show?.({ ms, kind })
}
