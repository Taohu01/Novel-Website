import { useSyncExternalStore } from 'react'
import theme from '../assets/audio/theme.mp3'

// One theme song for the whole site. It lives outside React so it keeps playing
// while the reader moves between pages.
const STORAGE_KEY = 'music'
const VOLUME = 0.225

let audio = null
const listeners = new Set()
const emit = () => listeners.forEach((listener) => listener())

function player() {
  if (!audio) {
    audio = new Audio(theme)
    audio.loop = true
    audio.volume = VOLUME
    audio.addEventListener('play', emit)
    audio.addEventListener('pause', emit)
  }
  return audio
}

const isPlaying = () => Boolean(audio && !audio.paused)

export function toggleMusic() {
  const a = player()
  if (a.paused) {
    localStorage.setItem(STORAGE_KEY, 'on')
    a.play().catch(() => {})
  } else {
    localStorage.setItem(STORAGE_KEY, 'off')
    a.pause()
  }
}

let started = false

// Starts the song once per visit unless the reader turned it off before.
// Browsers block sound until the first click or key press, so if the first try
// is refused it waits for one (a click on the music button itself handles itself).
export function startMusic() {
  if (started || localStorage.getItem(STORAGE_KEY) === 'off') return
  started = true
  player()
    .play()
    .catch(() => {
      const resume = (event) => {
        if (event.target?.closest?.('[data-music-toggle]')) return
        window.removeEventListener('pointerdown', resume)
        window.removeEventListener('keydown', resume)
        if (localStorage.getItem(STORAGE_KEY) !== 'off')
          player()
            .play()
            .catch(() => {})
      }
      window.addEventListener('pointerdown', resume)
      window.addEventListener('keydown', resume)
    })
}

const subscribe = (listener) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export const useMusicPlaying = () => useSyncExternalStore(subscribe, isPlaying, () => false)

export const MUSIC_QUOTE = 'She’s what keeps me alive. Music is what keeps me human.'
