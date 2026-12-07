// Live train positions for /api/rail/trains, from the snapshot the trains service (trains/,
// on a small VM) writes to Cloud Storage every 30 seconds. Each train in the snapshot has the
// station it last reported at and the next few, with best known times; this works out where
// it is now by time, so trains keep moving between snapshots. Positions are straight lines
// between stations: approximate, not the track.

const MAX_BOX_LAT = 3
const MAX_BOX_LON = 5
// A snapshot older than this means the trains service has stopped.
export const STALE_S = 5 * 60

export const parseTrainBox = (text) => {
  const parts = String(text ?? '').split(',').map(Number)
  if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n))) return null
  const [minLon, minLat, maxLon, maxLat] = parts
  if (minLon >= maxLon || minLat >= maxLat || maxLat - minLat > MAX_BOX_LAT || maxLon - minLon > MAX_BOX_LON) return null
  return { minLon, minLat, maxLon, maxLat }
}

const bearing = (a, b) => {
  const toRad = (d) => (d * Math.PI) / 180
  const y = Math.sin(toRad(b[1] - a[1])) * Math.cos(toRad(b[0]))
  const x = Math.cos(toRad(a[0])) * Math.sin(toRad(b[0])) - Math.sin(toRad(a[0])) * Math.cos(toRad(b[0])) * Math.cos(toRad(b[1] - a[1]))
  return Math.round(((Math.atan2(y, x) * 180) / Math.PI + 360) % 360)
}

// Where a snapshot train is at `nowS`. points: [lat, lon, arrive, depart, name], the first the
// station it last reported at.
export const trainPosition = (train, nowS) => {
  const { points } = train
  for (let i = 0; i < points.length; i++) {
    const [lat, lon, , depart, name] = points[i]
    const next = points[i + 1]
    // At (or not yet left) this station.
    if (nowS < depart || !next) {
      return { lat, lon, bearing: next ? bearing(points[i], next) : null, at: name, next: next?.[4] ?? null, moving: false }
    }
    if (nowS < next[2]) {
      const fraction = Math.min(1, Math.max(0, (nowS - depart) / Math.max(1, next[2] - depart)))
      return {
        lat: Math.round((lat + (next[0] - lat) * fraction) * 1e5) / 1e5,
        lon: Math.round((lon + (next[1] - lon) * fraction) * 1e5) / 1e5,
        bearing: bearing(points[i], next),
        at: null,
        next: next[4],
        moving: true,
      }
    }
  }
  return null
}

// The trains in `box` (all if null) at `nowS`, for the map.
export const trainsInBox = (file, nowS, box = null) => {
  const trains = []
  for (const train of file.trains) {
    const position = trainPosition(train, nowS)
    if (!position) continue
    if (box && (position.lat < box.minLat || position.lat > box.maxLat || position.lon < box.minLon || position.lon > box.maxLon)) continue
    trains.push({
      id: train.rid,
      headcode: train.id,
      operatorCode: train.toc,
      origin: train.from,
      destination: train.to,
      delayMinutes: train.delay,
      reportedAt: new Date(train.at * 1000).toISOString(),
      ...position,
    })
  }
  return trains
}
