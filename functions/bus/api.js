import { serviceDayStart } from './time.js'

// Pure functions behind /api/bus, working on the files written by build.js.

const MINUTE = 60_000

const stopInfo = (id, [name, indicator, locality, lat, lon], lines) => ({
  id,
  name,
  indicator,
  locality,
  lat,
  lon,
  ...(lines && { lines }),
})

// Timetabled departures from a stop, from `lookbackMinutes` ago (a late bus may still be
// coming) to `horizonMinutes` ahead, soonest first. `shard` is a parsed departures file.
// Each departure keeps `at` (epoch ms), `date` (service day) and `position` (stop number along
// its trip) for matching live buses. Returns null for an unknown stop.
export const scheduledDepartures = (shard, stopId, now, { lookbackMinutes = 30, horizonMinutes = 240 } = {}) => {
  const entry = shard.stops[stopId]
  if (!entry) return null

  const from = now - lookbackMinutes * MINUTE
  const to = now + horizonMinutes * MINUTE
  const departures = []

  shard.dates.forEach((date, d) => {
    const dayStart = serviceDayStart(date)
    const list = entry.d[d] ?? []
    for (let k = 0; k < list.length; k += 3) {
      const at = dayStart + list[k] * 1000
      if (at < from || at > to) continue
      const [line, destination, operator, mode, tripId] = shard.trips[list[k + 1]]
      departures.push({ id: `${tripId}:${date}`, tripId, line, destination, operator, mode, at, date, position: list[k + 2] })
    }
  })

  departures.sort((a, b) => a.at - b.at)
  return { stop: stopInfo(stopId, entry.m), departures }
}

// The board: timetabled departures merged with live estimates (Map of id -> estimate from
// live.js). Buses that have gone by are dropped; late tracked buses stay until they arrive.
// BODS sometimes carries one journey under several trip ids (overlapping datasets), so
// departures with the same line, destination and time are shown once, preferring a live one.
export const finaliseBoard = (scheduled, estimates, now, { limit = 30 } = {}) => {
  const departures = []
  const seen = new Map()

  for (const d of scheduled.departures) {
    const live = estimates.get(d.id)
    if (live?.passed) continue
    if (!live && d.at < now - MINUTE) continue
    const key = `${d.line}|${d.destination}|${d.at}`
    const earlier = seen.get(key)
    if (earlier && (earlier.live || !live)) continue
    if (earlier) earlier.dropped = true
    const sortAt = live ? Math.max(live.expected, now) : d.at
    const row = { live: Boolean(live), dropped: false }
    seen.set(key, row)
    departures.push([sortAt, row, {
      id: d.id,
      tripId: d.tripId,
      line: d.line,
      destination: d.destination,
      operator: d.operator,
      mode: d.mode,
      scheduled: new Date(d.at).toISOString(),
      expected: live ? new Date(sortAt).toISOString() : null,
      live: Boolean(live),
      ...(live && { delayMinutes: Math.round(live.delay / 60), vehicle: live.vehicle }),
    }])
  }

  return {
    stop: scheduled.stop,
    departures: departures
      .filter(([, row]) => !row.dropped)
      .sort((a, b) => a[0] - b[0])
      .slice(0, limit)
      .map(([, , departure]) => departure),
  }
}

// Timetable-only board (no live data).
export const upcomingDepartures = (shard, stopId, now, options) => {
  const scheduled = scheduledDepartures(shard, stopId, now)
  return scheduled && finaliseBoard(scheduled, new Map(), now, options)
}

// Search text for each stop: " name indicator locality " in lower case, words separated by spaces.
const searchText = (stop) => ` ${[stop[1], stop[2], stop[3]].join(' ').toLowerCase().replace(/[^a-z0-9]+/g, ' ')} `

export const prepareIndex = (file) => ({
  version: file.version,
  stops: file.stops,
  text: file.stops.map(searchText),
})

// Stops whose words start with every word of the query, best matches first.
export const searchStops = (index, query, limit = 20) => {
  const words = query.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean)
  if (!words.length) return []
  const phrase = ` ${words.join(' ')}`
  const hits = []

  index.text.forEach((text, i) => {
    if (!words.every((word) => text.includes(` ${word}`))) return
    const stop = index.stops[i]
    const name = ` ${stop[1].toLowerCase().replace(/[^a-z0-9]+/g, ' ')}`
    const score = name.startsWith(phrase) ? 3 : name.includes(phrase) ? 2 : 1
    // Stops where nothing departs (set-down only) go last.
    hits.push([stop[6].length ? score + 10 : score, i])
  })

  return hits
    .sort((a, b) => b[0] - a[0] || index.stops[a[1]][1].localeCompare(index.stops[b[1]][1]))
    .slice(0, limit)
    .map(([, i]) => {
      const [id, ...rest] = index.stops[i]
      return stopInfo(id, rest, rest[5])
    })
}

const EARTH_METRES = 6_371_000
const toRad = (deg) => (deg * Math.PI) / 180

export const distanceMetres = (lat1, lon1, lat2, lon2) => {
  const dLat = toRad(lat2 - lat1)
  const dLon = toRad(lon2 - lon1)
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2
  return 2 * EARTH_METRES * Math.asin(Math.sqrt(a))
}

// Stops within `radius` metres that have departures, nearest first.
export const nearbyStops = (index, lat, lon, { limit = 20, radius = 1000 } = {}) => {
  // Cheap box test first: 1 degree of latitude is ~111 km.
  const dLat = radius / 111_000
  const dLon = dLat / Math.cos(toRad(lat))
  const hits = []

  for (const stop of index.stops) {
    if (Math.abs(stop[4] - lat) > dLat || Math.abs(stop[5] - lon) > dLon || !stop[6].length) continue
    const distance = distanceMetres(lat, lon, stop[4], stop[5])
    if (distance <= radius) hits.push([distance, stop])
  }

  return hits
    .sort((a, b) => a[0] - b[0])
    .slice(0, limit)
    .map(([distance, [id, ...rest]]) => ({ ...stopInfo(id, rest, rest[5]), distance: Math.round(distance) }))
}
