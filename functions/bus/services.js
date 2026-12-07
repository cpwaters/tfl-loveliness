import { localArea } from './areas.js'

// Works out, for every route (a "service" to passengers), the stops it usually calls at in each
// direction, the areas it serves and where it runs between. Used by the National services pages.

// A route is listed under each area holding at least this share of its stops (and always under
// the area holding the most), so a cross-boundary service shows up on both sides.
const AREA_SHARE = 0.25
const MAX_AREAS = 4

// A second "direction" for a route whose trips don't say which way they run must carry at least
// this share of the busiest pattern's trips.
const MIN_REVERSE_SHARE = 0.1

// Grid for finding the local area around a national stop (a tram stop or a rail station): about
// 2 km square cells across Great Britain.
const CELL_LAT = 0.02
const CELL_LON = 0.03

const patternHash = (tripStart, tripOrder, stop, t) => {
  let hash = 0x811c9dc5
  for (let k = tripStart[t]; k < tripStart[t + 1]; k++) {
    hash ^= stop[tripOrder[k]]
    hash = Math.imul(hash, 0x01000193)
  }
  return `${hash >>> 0}:${tripStart[t + 1] - tripStart[t]}`
}

const createAreaFinder = (stops) => {
  let grid = null
  const cellKey = (lat, lon) => `${Math.floor(lat / CELL_LAT)},${Math.floor(lon / CELL_LON)}`
  const cache = new Map()

  return (s) => {
    const own = localArea(stops[s].id)
    if (own) return own
    if (cache.has(s)) return cache.get(s)
    if (!grid) {
      grid = new Map()
      stops.forEach((candidate, i) => {
        if (!localArea(candidate.id)) return
        const key = cellKey(candidate.lat, candidate.lon)
        if (!grid.has(key)) grid.set(key, [])
        grid.get(key).push(i)
      })
    }
    const { lat, lon } = stops[s]
    const row = Math.floor(lat / CELL_LAT)
    const col = Math.floor(lon / CELL_LON)
    let best = null
    let bestDistance = Infinity
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        for (const i of grid.get(`${row + dr},${col + dc}`) ?? []) {
          const dLat = stops[i].lat - lat
          const dLon = (stops[i].lon - lon) * Math.cos((lat * Math.PI) / 180)
          const distance = dLat * dLat + dLon * dLon
          if (distance < bestDistance) {
            bestDistance = distance
            best = localArea(stops[i].id)
          }
        }
      }
    }
    cache.set(s, best)
    return best
  }
}

// The busiest stopping pattern among `patterns` (Map of hash -> { count, trip }).
const busiest = (patterns, skip = () => false) => {
  let best = null
  for (const pattern of patterns.values()) {
    if (skip(pattern)) continue
    if (!best || pattern.count > best.count) best = pattern
  }
  return best
}

// `stopsOf(trip)` gives a trip's stop indices in calling order; `place(s)` a short name for where
// a stop is (its locality, else its own name).
export const buildServices = ({ feed, tripStart, tripOrder, stopsOf, place }) => {
  const { routes, stops, trips, lastStop, times } = feed
  const stop = times.stop.data
  const areaOf = createAreaFinder(stops)

  // route -> direction -> pattern hash -> { count, trip }
  const byRoute = new Map()
  const tripsToday = new Map()
  for (let t = 0; t < trips.length; t++) {
    if (tripStart[t + 1] - tripStart[t] < 2) continue
    const { route, direction, mask } = trips[t]
    if (!byRoute.has(route)) byRoute.set(route, new Map())
    const directions = byRoute.get(route)
    if (!directions.has(direction)) directions.set(direction, new Map())
    const patterns = directions.get(direction)
    const hash = patternHash(tripStart, tripOrder, stop, t)
    const pattern = patterns.get(hash)
    if (pattern) pattern.count++
    else patterns.set(hash, { count: 1, trip: t })
    if (mask & 1) tripsToday.set(route, (tripsToday.get(route) ?? 0) + 1)
  }

  const furthest = (list) => {
    const { lat, lon } = stops[list[0]]
    let best = list[0]
    let bestDistance = -1
    for (const s of list) {
      const distance = (stops[s].lat - lat) ** 2 + ((stops[s].lon - lon) * Math.cos((lat * Math.PI) / 180)) ** 2
      if (distance > bestDistance) {
        bestDistance = distance
        best = s
      }
    }
    return best
  }

  const destinationOf = (t) => trips[t].headsign || stops[lastStop[t]]?.name || ''

  const services = new Map()
  for (const [routeId, directions] of byRoute) {
    const route = routes.get(routeId)
    if (!route) continue

    // One entry per direction, busiest pattern first; '' (not stated) sorts first.
    const chosen = [...directions.keys()].sort().map((direction) => {
      const patterns = directions.get(direction)
      const best = busiest(patterns)
      let count = 0
      for (const pattern of patterns.values()) count += pattern.count
      return { direction, trip: best.trip, busiest: best.count, trips: count, patterns }
    })
    if (chosen.length === 1 && chosen[0].direction === '') {
      // No direction_id: look for a busy pattern running the other way.
      const [first] = chosen
      const main = stopsOf(first.trip)
      const reverse = busiest(first.patterns, ({ trip }) => {
        const other = stopsOf(trip)
        return other[0] === main[0] || other.at(-1) === main.at(-1)
      })
      if (reverse && reverse.count >= MIN_REVERSE_SHARE * first.busiest) {
        chosen.push({ direction: '', trip: reverse.trip, trips: reverse.count })
      }
    }

    const counts = new Map()
    let counted = 0
    const seen = new Set()
    for (const { trip } of chosen) {
      for (const s of stopsOf(trip)) {
        if (seen.has(s)) continue
        seen.add(s)
        const area = areaOf(s)
        if (!area) continue
        counts.set(area, (counts.get(area) ?? 0) + 1)
        counted++
      }
    }
    const ranked = [...counts].sort((a, b) => b[1] - a[1])
    const areas = ranked
      .filter(([, n], i) => i === 0 || n >= AREA_SHARE * counted)
      .slice(0, MAX_AREAS)
      .map(([area]) => area)

    // Where it runs between: the localities at each end, else the stop names. A circular
    // service starts and ends in the same place, so `to` is the place furthest round instead.
    const main = stopsOf(chosen[0].trip)
    let from = place(main[0])
    let to = place(main.at(-1))
    if (from === to) {
      from = stops[main[0]].name
      to = stops[main.at(-1)].name
    }
    const circular = from === to
    if (circular) {
      const far = furthest(main)
      to = place(far)
      if (to === place(main[0])) to = stops[far].name
    }

    services.set(routeId, {
      line: route.line,
      agency: route.agency,
      mode: route.mode,
      areas,
      from,
      to,
      tripsToday: tripsToday.get(routeId) ?? 0,
      circular,
      directions: chosen.map(({ direction, trip, trips: count }) => ({
        direction,
        destination: destinationOf(trip),
        trips: count,
        stops: stopsOf(trip),
      })),
    })
  }
  return services
}
