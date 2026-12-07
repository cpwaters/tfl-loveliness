import { useCallback, useEffect, useRef, useState } from 'react'
import useMediaQuery from './useMediaQuery'

// A phone held sideways: a landscape viewport too short for the normal page.
export const PHONE_LANDSCAPE = '(orientation: landscape) and (max-height: 500px)'

// An upright touch screen, where a full-screen board is shown turned sideways (_board.scss).
export const BOARD_TURNED = '(orientation: portrait) and (pointer: coarse)'

// How long changing board takes (matches .platform--enter/leave/fade in _board.scss): a slide,
// or a fade, where the old board's information fades out and then the new board's fades in.
const TRANSITION_MS = { slide: 300, fade: 600 }

const inPhoneLandscape = () => window.matchMedia(PHONE_LANDSCAPE).matches

// Decides which departure board, if any, fills the screen.
//
// - Tapping a board opens it. Where the browser allows, it goes truly full screen and locks to
//   landscape (Android). Elsewhere (iPhone) CSS fills the viewport and turns the board sideways
//   while the phone is upright; see .platform--full in _board.scss.
// - Turning a phone sideways opens the board by itself when the page has only one.
// - With more than one board, `step(1)` / `step(-1)` move to the next or previous one (swipe,
//   arrow keys or the arrows on the board; see BoardFrame). For that to work in real full
//   screen, pass `containerRef`, a ref to an element holding all the boards: it is what goes
//   full screen, and the selected board covers it. `step(1, 'fade')` fades instead of sliding.
// - `onClose` is called whenever the full-screen board is closed, however that happens.
export default function useBoardFullscreen(boardIds, { containerRef, onClose } = {}) {
  const landscape = useMediaQuery(PHONE_LANDSCAPE)
  const [selected, setSelected] = useState(null)
  // Closed while sideways: stays closed until the phone is turned upright again.
  const [dismissed, setDismissed] = useState(false)
  // The change of board in progress after stepping: the board going, which way, and how.
  const [slide, setSlide] = useState(null)
  const onCloseRef = useRef(onClose)

  useEffect(() => {
    onCloseRef.current = onClose
  })

  useEffect(() => {
    if (!slide) return undefined
    const timer = setTimeout(() => setSlide(null), TRANSITION_MS[slide.kind])
    return () => clearTimeout(timer)
  }, [slide])

  useEffect(() => {
    const mql = window.matchMedia(PHONE_LANDSCAPE)
    const onChange = () => {
      if (!mql.matches) setDismissed(false)
    }
    mql.addEventListener('change', onChange)
    return () => mql.removeEventListener('change', onChange)
  }, [])

  const close = useCallback(() => {
    setSelected(null)
    onCloseRef.current?.()
    if (inPhoneLandscape()) setDismissed(true)
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
  }, [])

  // Leaving real full screen another way (back gesture, Esc) closes the board too.
  useEffect(() => {
    const onChange = () => {
      if (!document.fullscreenElement) close()
    }
    document.addEventListener('fullscreenchange', onChange)
    return () => document.removeEventListener('fullscreenchange', onChange)
  }, [close])

  // Must run inside the tap's event handler: browsers only allow full screen from a user gesture.
  const open = useCallback((id, element) => {
    setSelected(id)
    const target = containerRef?.current ?? element
    if (!target?.requestFullscreen || document.fullscreenElement) return
    target
      .requestFullscreen({ navigationUI: 'hide' })
      .then(() => screen.orientation?.lock?.('landscape'))
      // Not supported (iPhone, desktop orientation lock): the CSS overlay still covers the window.
      .catch(() => {})
  }, [containerRef])

  const auto = landscape && !dismissed && boardIds.length === 1 ? boardIds[0] : null
  const activeId = boardIds.includes(selected) ? selected : auto
  const index = boardIds.indexOf(activeId)
  const count = boardIds.length
  const nextId = count > 1 && index >= 0 ? boardIds[(index + 1) % count] : null
  const previousId = count > 1 && index >= 0 ? boardIds[(index - 1 + count) % count] : null

  // Wraps around at either end. The new board slides in from that side as the old one slides out.
  const step = useCallback(
    (delta, kind = 'slide') => {
      const id = delta > 0 ? nextId : previousId
      if (!id) return
      setSlide({ from: activeId, direction: delta > 0 ? 'next' : 'back', kind })
      setSelected(id)
    },
    [nextId, previousId, activeId],
  )

  const sliding = slide && slide.from !== activeId && boardIds.includes(slide.from) ? slide : null

  return {
    activeId,
    open,
    close,
    step,
    index,
    count,
    leavingId: sliding?.from ?? null,
    slideDirection: sliding?.direction ?? null,
    transition: sliding?.kind ?? null,
  }
}
