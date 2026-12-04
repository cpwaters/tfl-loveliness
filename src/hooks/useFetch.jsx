import { useEffect, useState } from 'react'

// Fetch JSON for `url`. `loading` is derived (rather than set inside the effect) by
// comparing the URL we have a result for with the one requested.
const useFetch = (url) => {
  const [result, setResult] = useState({ url: null, data: null, error: null })

  useEffect(() => {
    const controller = new AbortController()

    fetch(url, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error(`Request failed: ${response.status}`)
        return response.json()
      })
      .then(
        (data) => setResult({ url, data, error: null }),
        (error) => {
          if (error.name !== 'AbortError') setResult({ url, data: null, error })
        },
      )

    return () => controller.abort()
  }, [url])

  const loading = result.url !== url
  return { data: loading ? null : result.data, loading, error: loading ? null : result.error }
}

export default useFetch
