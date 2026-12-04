// National Rail station list (uk-railway-stations, ODbL). Loaded on demand as its own chunk.
let stationsPromise

export const loadRailStations = () => {
  stationsPromise ??= import('uk-railway-stations/stations.json').then(({ default: stations }) =>
    stations.map(({ stationName, crsCode }) => ({
      name: stationName,
      crs: crsCode,
      key: stationName.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(),
    })),
  )
  return stationsPromise
}

const normalise = (text) => text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

// Exact CRS code first, then names starting with the query, then word starts, then anywhere.
export const searchRailStations = (stations, query, limit = 8) => {
  const q = normalise(query)
  if (!q) return []
  const crs = query.trim().toUpperCase()

  const rank = (station) => {
    if (station.crs === crs) return 0
    if (station.key.startsWith(q)) return 1
    if (station.key.includes(` ${q}`)) return 2
    if (station.key.includes(q)) return 3
    return -1
  }

  return stations
    .map((station) => [rank(station), station])
    .filter(([r]) => r >= 0)
    .sort(([a, s1], [b, s2]) => a - b || s1.name.localeCompare(s2.name))
    .slice(0, limit)
    .map(([, station]) => station)
}
