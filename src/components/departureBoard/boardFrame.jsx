import { useEffect, useRef } from 'react'
import useFavourites from '../../hooks/useFavourites'
import { BOARD_TURNED } from '../../hooks/useBoardFullscreen'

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

const StarIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 3.5l2.6 5.3 5.9.9-4.25 4.1 1 5.8L12 16.9l-5.25 2.7 1-5.8L3.5 9.7l5.9-.9z" />
  </svg>
)

const ArrowIcon = ({ back }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d={back ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'} />
  </svg>
)

// Star or unstar a board as a favourite.
const StarButton = ({ board }) => {
  const { isFavourite, toggle } = useFavourites()
  const starred = isFavourite(board)
  return (
    <button
      type="button"
      className={`platform__toggle platform__star${starred ? ' platform__star--on' : ''}`}
      onClick={() => toggle(board)}
      aria-pressed={starred}
      aria-label={`${starred ? 'Remove' : 'Add'} ${board.name} ${board.label} ${starred ? 'from' : 'to'} favourites`}
      title={starred ? 'Remove from favourites' : 'Add to favourites'}
    >
      <StarIcon />
    </button>
  )
}

// Shortest swipe, in pixels, that moves to another board.
const SWIPE_PX = 50

// A titled departure board that can fill the screen. `fullscreen` comes from useBoardFullscreen.
// With `favourite` (a board description, see useFavourites) it has a star to keep it as a
// favourite. With `showStation` the station name is shown before the heading all the time,
// not only when full screen. `fullTools` are extra controls shown only when full screen.
// `credit` is the feed's credit (see boardCredit.jsx), shown under the board when full screen;
// pages show it once below their boards otherwise.
const BoardFrame = ({ id, label, station, showStation, heading, aside, fullTools, favourite, credit, fullscreen, children }) => {
  const ref = useRef(null)
  const touch = useRef(null)
  const full = fullscreen.activeId === id
  const { open, close, step, index, count, slideDirection, transition } = fullscreen
  const canStep = full && count > 1
  // Sliding out after a step to another board: still covering the screen until it has gone.
  const leaving = fullscreen.leavingId === id
  const motion =
    transition === 'fade'
      ? full ? ' platform--fade-in' : leaving ? ' platform--fade-out' : ''
      : slideDirection && (full ? ` platform--enter-${slideDirection}` : leaving ? ` platform--leave-${slideDirection}` : '')

  useEffect(() => {
    if (!full) return undefined
    const root = document.documentElement
    // Leaving real full screen can jump the page to the top; put it back where it was.
    const scrollY = window.scrollY
    root.classList.add('has-full-board')
    const onKey = (event) => {
      if (event.key === 'Escape') close()
      if (event.key === 'ArrowRight') step(1)
      if (event.key === 'ArrowLeft') step(-1)
    }
    window.addEventListener('keydown', onKey)
    return () => {
      root.classList.remove('has-full-board')
      window.removeEventListener('keydown', onKey)
      requestAnimationFrame(() => window.scrollTo(0, scrollY))
    }
  }, [full, close, step])

  const openThis = () => {
    if (!full) open(id, ref.current)
  }

  const onTouchStart = (event) => {
    if (!canStep || event.touches.length !== 1) return
    const { clientX, clientY } = event.touches[0]
    touch.current = { x: clientX, y: clientY }
  }

  const onTouchEnd = (event) => {
    const start = touch.current
    touch.current = null
    if (!canStep || !start) return
    const { clientX, clientY } = event.changedTouches[0]
    let dx = clientX - start.x
    let dy = clientY - start.y
    // An upright phone shows the board turned sideways (see _board.scss), so the board's
    // left-to-right runs down the screen.
    if (window.matchMedia(BOARD_TURNED).matches) [dx, dy] = [dy, -dx]
    if (Math.abs(dx) < SWIPE_PX || Math.abs(dx) < Math.abs(dy) * 1.5) return
    step(dx < 0 ? 1 : -1)
  }

  return (
    <section
      ref={ref}
      className={`platform${full || leaving ? ' platform--full' : ''}${motion || ''}`}
      aria-label={label}
      inert={leaving}
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
    >
      <div className="platform__head">
        <h2 className="platform__name">
          {(full || showStation) && station && <span className="platform__station">{station}</span>}
          {heading}
        </h2>
        <div className="platform__tools">
          {aside}
          {full && fullTools}
          {canStep && (
            <span className="platform__position" aria-live="polite">
              {index + 1} / {count}
            </span>
          )}
          {favourite && !full && <StarButton board={favourite} />}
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
      {(full || leaving) && credit && <p className="platform__credit">{credit}</p>}
      {canStep && (
        <>
          <button type="button" className="platform__step platform__step--back" onClick={() => step(-1)} aria-label="Previous board">
            <ArrowIcon back />
          </button>
          <button type="button" className="platform__step platform__step--next" onClick={() => step(1)} aria-label="Next board">
            <ArrowIcon />
          </button>
        </>
      )}
    </section>
  )
}

export default BoardFrame
