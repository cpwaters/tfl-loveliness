import { useEffect, useState } from 'react'

// Looping through full-screen boards on a timer, like a station's rotating display.

const SECONDS_KEY = 'transport-loveliness:loop-seconds'
export const MIN_SECONDS = 5
export const MAX_SECONDS = 60
export const STEP_SECONDS = 5
const DEFAULT_SECONDS = 15

const readSeconds = () => {
  try {
    const seconds = Number(localStorage.getItem(SECONDS_KEY))
    return seconds >= MIN_SECONDS && seconds <= MAX_SECONDS ? seconds : DEFAULT_SECONDS
  } catch {
    return DEFAULT_SECONDS
  }
}

// While `looping` and a board is full screen, fades to the next board every `seconds`. Moving
// board by hand restarts the count. Keeps the screen awake while it plays.
const useBoardLoop = (fullscreen, looping) => {
  const [seconds, setSecondsState] = useState(readSeconds)
  const { activeId, count, step } = fullscreen
  const playing = looping && activeId != null && count > 1

  const setSeconds = (value) => {
    setSecondsState(value)
    try {
      localStorage.setItem(SECONDS_KEY, String(value))
    } catch {
      // Not saved; still used for now.
    }
  }

  useEffect(() => {
    if (!playing) return undefined
    const timer = setTimeout(() => step(1, 'fade'), seconds * 1000)
    return () => clearTimeout(timer)
  }, [playing, activeId, seconds, step])

  useEffect(() => {
    if (!playing || !navigator.wakeLock) return undefined
    let lock = null
    let stopped = false
    const request = () =>
      navigator.wakeLock
        .request('screen')
        .then((next) => {
          if (stopped) next.release().catch(() => {})
          else lock = next
        })
        .catch(() => {})
    // The browser drops the lock when the page is hidden; take it again on return.
    const onVisible = () => {
      if (document.visibilityState === 'visible') request()
    }
    request()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      stopped = true
      lock?.release().catch(() => {})
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [playing])

  return { playing, seconds, setSeconds }
}

export default useBoardLoop
