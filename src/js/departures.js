import { naturalSort } from './format'
import { cleanStopName } from './lines'

export const REFRESH_MS = 30_000

const UNCONFIRMED = 'Platform to be confirmed'
const DEPARTED_GRACE_S = 30

export const platformLabel = (name) => {
  if (!name || /unknown|^null$/i.test(name)) return UNCONFIRMED
  // Bus stops report just their stop letter, e.g. "Q".
  return /^[A-Z0-9]{1,3}$/i.test(name) ? `Stop ${name}` : name
}

export const secondsUntil = (iso, now) => Math.round((Date.parse(iso) - now.getTime()) / 1000)

export const dueLabel = (seconds) => (seconds < 60 ? 'Due' : `${Math.floor(seconds / 60)} min`)

export const formatTime = (date, { seconds = false } = {}) =>
  date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', ...(seconds && { second: '2-digit' }) })

// Live buses count down, like stop displays; timetabled ones show the clock time.
export const busTimeLabel = (departure, now) =>
  departure.live
    ? dueLabel(Math.max(0, secondsUntil(departure.expected ?? departure.scheduled, now)))
    : formatTime(new Date(departure.scheduled))

// Arrivals -> [[platform, departures]], soonest first, platforms in natural order with
// unconfirmed platforms last. Drops duplicates, trains terminating here and ones already gone.
export const groupByPlatform = (arrivals, stopId, now) => {
  const seen = new Set()
  const upcoming = arrivals
    .filter((a) => {
      if (seen.has(a.id)) return false
      seen.add(a.id)
      return a.destinationNaptanId !== stopId && secondsUntil(a.expectedArrival, now) >= -DEPARTED_GRACE_S
    })
    .sort((a, b) => Date.parse(a.expectedArrival) - Date.parse(b.expectedArrival))

  const byPlatform = new Map()
  for (const a of upcoming) {
    const key = platformLabel(a.platformName)
    byPlatform.set(key, [...(byPlatform.get(key) ?? []), a])
  }

  return [...byPlatform].sort(([a], [b]) => {
    if (a === UNCONFIRMED) return 1
    if (b === UNCONFIRMED) return -1
    return naturalSort(a, b)
  })
}

// Stops after `stopId` up to `destinationId`, from a /Line/{id}/Route/Sequence/all response.
// TfL lists some routes in the opposite order to the train's labelled direction, so routes
// are matched either way round; the shortest match wins so split lines pick the right branch.
export const callingPoints = (sequence, stopId, destinationId) => {
  const names = new Map(
    (sequence?.stopPointSequences ?? []).flatMap((s) => s.stopPoint).map((sp) => [sp.id, sp.name]),
  )
  let best = null
  for (const { naptanIds } of sequence?.orderedLineRoutes ?? []) {
    const from = naptanIds.indexOf(stopId)
    const to = naptanIds.indexOf(destinationId)
    if (from === -1 || to === -1 || from === to) continue
    const stops = from < to ? naptanIds.slice(from + 1, to + 1) : naptanIds.slice(to, from).reverse()
    if (!best || stops.length < best.length) best = stops
  }
  return (best ?? []).map((id) => cleanStopName(names.get(id) ?? id))
}

// A BODS stop's departures (from /api/bus/departures) that haven't left yet.
export const upcomingBusDepartures = (data, now) =>
  (data?.departures ?? []).filter((d) => secondsUntil(d.expected ?? d.scheduled, now) >= -DEPARTED_GRACE_S)
