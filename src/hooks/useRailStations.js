import { useEffect, useState } from 'react'
import { loadRailStations } from '../js/railStations'

// Loads the national station list the first time `enabled` is true.
const useRailStations = (enabled) => {
  const [stations, setStations] = useState(null)

  useEffect(() => {
    if (!enabled || stations) return
    let active = true
    loadRailStations().then((list) => {
      if (active) setStations(list)
    })
    return () => {
      active = false
    }
  }, [enabled, stations])

  return stations
}

export default useRailStations
