import { useEffect, useRef } from 'react'

const ExpandIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
  </svg>
)

const CloseIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M6 6l12 12M18 6L6 18" />
  </svg>
)

// A titled departure board that can fill the screen. `fullscreen` comes from useBoardFullscreen.
const BoardFrame = ({ id, label, station, heading, aside, fullscreen, children }) => {
  const ref = useRef(null)
  const full = fullscreen.activeId === id
  const { open, close } = fullscreen

  useEffect(() => {
    if (!full) return undefined
    const root = document.documentElement
    // Leaving real full screen can jump the page to the top; put it back where it was.
    const scrollY = window.scrollY
    root.classList.add('has-full-board')
    const onKey = (event) => {
      if (event.key === 'Escape') close()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      root.classList.remove('has-full-board')
      window.removeEventListener('keydown', onKey)
      requestAnimationFrame(() => window.scrollTo(0, scrollY))
    }
  }, [full, close])

  const openThis = () => {
    if (!full) open(id, ref.current)
  }

  return (
    <section ref={ref} className={`platform${full ? ' platform--full' : ''}`} aria-label={label}>
      <div className="platform__head">
        <h2 className="platform__name">
          {full && station && <span className="platform__station">{station}</span>}
          {heading}
        </h2>
        <div className="platform__tools">
          {aside}
          <button
            type="button"
            className="platform__toggle"
            onClick={full ? close : openThis}
            aria-label={full ? 'Exit full screen' : `Show ${label} full screen`}
            title={full ? 'Exit full screen' : 'Full screen'}
          >
            {full ? <CloseIcon /> : <ExpandIcon />}
          </button>
        </div>
      </div>
      {/* Tapping the board itself is the quick way in on a phone; the button above is the accessible one. */}
      <div className="platform__board" onClick={openThis}>
        {children}
      </div>
    </section>
  )
}

export default BoardFrame
