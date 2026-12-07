import { useEffect, useState } from 'react'

const IDLE = { data: null, loading: false, error: null, updatedAt: null }

// Fetch JSON for `url` (pass null to skip). With `refreshMs`, re-fetches on an interval
// while the tab is visible, keeping the last good data if a refresh fails. With `keepPrevious`,
// the previous URL's data stays available (marked loading) until the new URL's arrives, so a
// map doesn't empty while it is panned.
// `loading` is derived by comparing the URL we have a result for with the one requested.
const useFetch = (url, { refreshMs, keepPrevious = false } = {}) => {
  const [result, setResult] = useState({ url: null, data: null, error: null, updatedAt: null })

  useEffect(() => {
    if (!url) return undefined
    let controller

    const load = () => {
      controller?.abort()
      controller = new AbortController()

      fetch(url, { signal: controller.signal })
        .then((response) => {
          if (!response.ok) throw new Error(`Request failed: ${response.status}`)
          return response.json()
        })
        .then(
          (data) => setResult({ url, data, error: null, updatedAt: new Date() }),
          (error) => {
            if (error.name === 'AbortError') return
            setResult((prev) => {
              const same = prev.url === url
              return { url, data: same ? prev.data : null, error, updatedAt: same ? prev.updatedAt : null }
            })
          },
        )
    }

    load()
    const timer = refreshMs
      ? setInterval(() => {
          if (!document.hidden) load()
        }, refreshMs)
      : undefined

    return () => {
      controller?.abort()
      clearInterval(timer)
    }
  }, [url, refreshMs])

  if (!url) return IDLE

  const loading = result.url !== url
  if (loading) return keepPrevious ? { ...IDLE, data: result.data, loading } : { ...IDLE, loading }
  return { data: result.data, loading, error: result.error, updatedAt: result.updatedAt }
}

export default useFetch
