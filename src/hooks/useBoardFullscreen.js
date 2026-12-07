import { useCallback, useEffect, useState } from 'react'
import useMediaQuery from './useMediaQuery'

// A phone held sideways: a landscape viewport too short for the normal page.
export const PHONE_LANDSCAPE = '(orientation: landscape) and (max-height: 500px)'

const inPhoneLandscape = () => window.matchMedia(PHONE_LANDSCAPE).matches

// Decides which departure board, if any, fills the screen.
//
// - Tapping a board opens it. Where the browser allows, it goes truly full screen and locks to
//   landscape (Android). Elsewhere (iPhone) CSS fills the viewport and turns the board sideways
//   while the phone is upright; see .platform--full in _board.scss.
// - Turning a phone sideways opens the board by itself when the page has only one.
export default function useBoardFullscreen(boardIds) {
  const landscape = useMediaQuery(PHONE_LANDSCAPE)
  const [selected, setSelected] = useState(null)
  // Closed while sideways: stays closed until the phone is turned upright again.
  const [dismissed, setDismissed] = useState(false)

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
    if (!element?.requestFullscreen || document.fullscreenElement) return
    element
      .requestFullscreen({ navigationUI: 'hide' })
      .then(() => screen.orientation?.lock?.('landscape'))
      // Not supported (iPhone, desktop orientation lock): the CSS overlay still covers the window.
      .catch(() => {})
  }, [])

  const auto = landscape && !dismissed && boardIds.length === 1 ? boardIds[0] : null
  const activeId = boardIds.includes(selected) ? selected : auto

  return { activeId, open, close }
}
