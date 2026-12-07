import { decodeVehicles } from './gtfsrt.js'
import { serviceDayStart } from './time.js'

// Live times for buses. BODS publishes where each bus is (GPS) and which timetabled trip it is
// running, but not when it will reach each stop. So we place the bus on its trip's route,
// compare that with where the timetable says it should be by now, and carry the delay forward.

export const STALE_MS = 3 * 60_000 // ignore positions older than this (parked, lost signal)
export const MAX_OFF_ROUTE_M = 400 // further than this from the route: can't place the bus
const SCHEDULE_PENALTY_M_PER_S = 0.25 // tie-break for routes that pass the same spot twice
const MAX_EARLY_S = 120 // buses mostly wait at timing points, so cap how early we predict
const PASSED_M = 30 // this far beyond the stop (allowing for GPS error), the bus has left

const METRES_PER_DEG_LAT = 110_540
const METRES_PER_DEG_LON = 111_320

// Finds where along a trip a point is: the nearest stretch between two stops, and how far
// along it. `stops` is [lat, lon, seconds, ...]; `atSecs` is when the bus was there, in
// service-day seconds, used to prefer the right pass on loops and out-and-back routes.
export const locateOnTrip = (stops, lat, lon, atSecs) => {
  const count = stops.length / 3
  if (count < 2) return null
  const kx = METRES_PER_DEG_LON * Math.cos((lat * Math.PI) / 180)
  const ky = METRES_PER_DEG_LAT
  let best = null

  for (let j = 0; j < count - 1; j++) {
    const ax = (stops[3 * j + 1] - lon) * kx
    const ay = (stops[3 * j] - lat) * ky
    const bx = (stops[3 * j + 4] - lon) * kx
    const by = (stops[3 * j + 3] - lat) * ky
    const dx = bx - ax
    const dy = by - ay
    const lengthSq = dx * dx + dy * dy
    // The bus is at the origin; project it onto the stretch A-B.
    const fraction = lengthSq ? Math.min(1, Math.max(0, -(ax * dx + ay * dy) / lengthSq)) : 0
    const distance = Math.hypot(ax + fraction * dx, ay + fraction * dy)
    const scheduledSecs = stops[3 * j + 2] + fraction * (stops[3 * j + 5] - stops[3 * j + 2])
    const cost = distance + SCHEDULE_PENALTY_M_PER_S * Math.abs(atSecs - scheduledSecs)
    if (!best || cost < best.cost) best = { segment: j, fraction, distance, scheduledSecs, cost, length: Math.sqrt(lengthSq) }
  }

  return best
}

// Estimates when a tracked bus will leave the stop at `position` along its trip.
// Returns { passed: true } once the bus has gone by, null if it can't be placed.
export const estimateDeparture = ({ tripStops, position, vehicle, dayStart }) => {
  const reportSecs = (vehicle.reportedAt - dayStart) / 1000
  const located = locateOnTrip(tripStops, vehicle.lat, vehicle.lon, reportSecs)
  if (!located || located.distance > MAX_OFF_ROUTE_M) return null
  const beyond = located.segment > position || (located.segment === position && located.fraction * located.length > PASSED_M)
  if (beyond) return { passed: true }

  const delay = reportSecs - located.scheduledSecs
  // Still at the first stop: it will leave on time at the earliest.
  const started = located.segment > 0 || located.fraction > 0.05
  const applied = Math.max(delay, started ? -MAX_EARLY_S : 0)
  const expected = dayStart + (tripStops[3 * position + 2] + applied) * 1000

  return { passed: false, expected, delay: Math.round(applied), vehicle: vehicle.vehicle }
}

// Live estimates for a board's departures: Map of departure id -> estimate.
// getVehicles() returns the Map from decodeVehicles; getTripStops(tripId) the trip's stops.
export const liveEstimates = async (departures, now, { getVehicles, getTripStops }) => {
  const vehicles = await getVehicles()
  const tracked = departures.filter((d) => {
    const vehicle = vehicles.get(d.id)
    return vehicle && now - vehicle.reportedAt < STALE_MS
  })

  const results = await Promise.all(
    tracked.map(async (d) => {
      const tripStops = await getTripStops(d.tripId)
      if (!tripStops) return null
      const estimate = estimateDeparture({
        tripStops,
        position: d.position,
        vehicle: vehicles.get(d.id),
        dayStart: serviceDayStart(d.date),
      })
      return estimate && [d.id, estimate]
    }),
  )

  return new Map(results.filter(Boolean))
}

// Vehicles are fetched for a box around the stop. Stops are grouped into cells so neighbours
// share one request, and each box reaches ~25 km beyond its cell: far enough to see buses that
// are up to an hour away.
const CELL_LAT = 0.1
const CELL_LON = 0.15
const MARGIN_LAT = 0.25
const MARGIN_LON = 0.4
const VEHICLES_TTL_MS = 20_000
const MAX_CELLS = 100

export const cellBox = (lat, lon) => {
  const minLat = Math.floor(lat / CELL_LAT) * CELL_LAT
  const minLon = Math.floor(lon / CELL_LON) * CELL_LON
  const r = (n) => n.toFixed(3)
  return {
    key: `${r(minLat)},${r(minLon)}`,
    // BODS order: minLongitude, minLatitude, maxLongitude, maxLatitude
    boundingBox: [minLon - MARGIN_LON, minLat - MARGIN_LAT, minLon + CELL_LON + MARGIN_LON, minLat + CELL_LAT + MARGIN_LAT]
      .map(r)
      .join(','),
  }
}

// fetchFeed(boundingBox) resolves to the GTFS-RT bytes for that box.
export const createVehicleSource = (fetchFeed) => {
  const cache = new Map()

  return (lat, lon) => {
    const { key, boundingBox } = cellBox(lat, lon)
    const hit = cache.get(key)
    if (hit && Date.now() - hit.at < VEHICLES_TTL_MS) return hit.vehicles

    const vehicles = fetchFeed(boundingBox).then(decodeVehicles)
    cache.set(key, { at: Date.now(), vehicles })
    vehicles.catch(() => cache.delete(key))
    if (cache.size > MAX_CELLS) cache.delete(cache.keys().next().value)
    return vehicles
  }
}
