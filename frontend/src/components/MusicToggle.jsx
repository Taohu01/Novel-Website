import { useEffect } from 'react'
import { MUSIC_QUOTE, startMusic, toggleMusic, useMusicPlaying } from '../lib/music'

// Play/pause for the theme song, with the quote beside it.
// tone="scene" is for the dark opening scene, tone="bar" for the menu bar.
export default function MusicToggle({ tone = 'bar', className = '' }) {
  const playing = useMusicPlaying()

  useEffect(startMusic, [])

  return (
    <button
      type="button"
      data-music-toggle
      onClick={toggleMusic}
      aria-pressed={playing}
      aria-label={`${playing ? 'Pause music' : 'Play music'}: ${MUSIC_QUOTE}`}
      title={playing ? 'Pause music' : 'Play music'}
      className={`music-toggle is-${tone} ${playing ? 'is-playing' : ''} ${className}`}
    >
      <span className="music-bars" aria-hidden="true">
        <i />
        <i />
        <i />
        <i />
      </span>
      <span className="music-quote">{MUSIC_QUOTE}</span>
    </button>
  )
}
