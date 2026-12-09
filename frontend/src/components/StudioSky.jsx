import { useEffect, useRef, useState } from 'react'
import cloud1 from '../assets/studio/cloud-1.png'
import cloud2 from '../assets/studio/cloud-2.png'
import whale1 from '../assets/studio/whale-1.png'
import whale2 from '../assets/studio/whale-2.png'

// Decoration behind the Home studio: when the studio reaches the top of the screen
// (e.g. after gliding down from the opening scene) one whale swims in from the right
// and another, lower, from the left, each riding a cloud. Scrolling back up sends them off again.
export default function StudioSky() {
  const ref = useRef(null)
  const [arrived, setArrived] = useState(false)

  useEffect(() => {
    // Only the top third of the screen counts, so they arrive as the studio settles at the top.
    const observer = new IntersectionObserver(([entry]) => setArrived(entry.isIntersecting), {
      rootMargin: '0px 0px -65% 0px',
    })
    observer.observe(ref.current)
    return () => observer.disconnect()
  }, [])

  return (
    <div ref={ref} aria-hidden="true" className={`studio-sky ${arrived ? 'is-in' : ''}`}>
      <div className="sky-group is-right">
        <img src={whale2} alt="" className="sky-whale" />
        <img src={cloud2} alt="" className="sky-cloud" />
      </div>
      <div className="sky-group is-left">
        <img src={whale1} alt="" className="sky-whale" />
        <img src={cloud1} alt="" className="sky-cloud" />
      </div>
    </div>
  )
}
