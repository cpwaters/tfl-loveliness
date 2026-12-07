import { locateOnTrip, MAX_OFF_ROUTE_M, STALE_MS } from './live.js'
import { serviceDayStart } from './time.js'

// Pure functions behind the National services pages and the live map, working on the
// services file (store.services()) and the areas from the NPTG (areas.js).

// What the pages call "bus" and "tram".
export const MODE_GROUPS = {
  bus: ['bus', 'coach'],
  tram: ['tram', 'metro', 'cable car'],
}

export const groupOf = (mode) => Object.keys(MODE_GROUPS).find((group) => MODE_GROUPS[group].includes(mode)) ?? null

const byLine = (a, b) => a.localeCompare(b, 'en', { numeric: true })
const byName = (a, b) => a.name.localeCompare(b.name, 'en')

// Rows of the services file as objects.
const eachService = function* (services, group) {
  const modes = MODE_GROUPS[group] ?? []
  for (const [id, [line, operator, mode, areas, from, to, tripsToday, circular]] of Object.entries(services.routes)) {
    if (modes.includes(mode)) yield { id, line, operator, mode, areas, from, to, tripsToday, circular: Boolean(circular) }
  }
}

const operatorName = (services, id) => services.operators[id]?.[0] || 'Unknown operator'

// Regions and their areas, with how many services and operators each has for `group`.
export const servicesOverview = (services, group, { areas, regions }) => {
  const counts = new Map()
  let total = 0
  for (const service of eachService(services, group)) {
    total++
    for (const area of service.areas) {
      if (!counts.has(area)) counts.set(area, { services: 0, operators: new Set() })
      const count = counts.get(area)
      count.services++
      count.operators.add(operatorName(services, service.operator))
    }
  }

  const byRegion = new Map()
  for (const [code, { services: n, operators }] of counts) {
    const area = areas[code]
    if (!area) continue
    if (!byRegion.has(area.region)) byRegion.set(area.region, [])
    byRegion.get(area.region).push({ code, name: area.name, services: n, operators: operators.size })
  }

  return {
    mode: group,
    services: total,
    regions: [...byRegion]
      .map(([code, list]) => ({ code, name: regions[code] ?? code, areas: list.sort(byName) }))
      .sort(byName),
  }
}

// An area's services for `group`, by operator (busiest operator first). Operators that publish
// under several ids with one name are merged. Returns null for an unknown area.
export const areaServices = (services, group, code, { areas, regions }) => {
  const area = areas[code]
  if (!area || area.national) return null

  const operators = new Map()
  for (const service of eachService(services, group)) {
    if (!service.areas.includes(code)) continue
    const name = operatorName(services, service.operator)
    if (!operators.has(name)) operators.set(name, { name, codes: new Set(), services: [] })
    const operator = operators.get(name)
    const noc = services.operators[service.operator]?.[1]
    if (noc) operator.codes.add(noc)
    operator.services.push({
      id: service.id,
      line: service.line,
      mode: service.mode,
      from: service.from,
      to: service.to,
      circular: service.circular,
      tripsToday: service.tripsToday,
      areas: service.areas.filter((a) => a !== code).map((a) => ({ code: a, name: areas[a]?.name ?? a })),
    })
  }

  return {
    mode: group,
    area: { code, name: area.name, region: { code: area.region, name: regions[area.region] ?? area.region } },
    operators: [...operators.values()]
      .map(({ name, codes, services: list }) => ({ name, codes: [...codes].sort(), services: list.sort((a, b) => byLine(a.line, b.line)) }))
      .sort((a, b) => b.services.length - a.services.length || a.name.localeCompare(b.name, 'en')),
  }
}

// One service with its stops in each direction, or null for an unknown route.
// `directions` is from store.route().
export const serviceDetail = (services, routeId, directions, { areas }) => {
  const row = services.routes[routeId]
  if (!row || !directions) return null
  const [line, operator, mode, serviceAreas, from, to, tripsToday, circular] = row
  return {
    id: routeId,
    line,
    mode,
    group: groupOf(mode),
    operator: { name: operatorName(services, operator), code: services.operators[operator]?.[1] || null },
    areas: serviceAreas.map((code) => ({ code, name: areas[code]?.name ?? code })),
    from,
    to,
    circular: Boolean(circular),
    tripsToday,
    directions: directions.map(([direction, destination, trips, stops]) => ({
      direction,
      destination,
      trips,
      stops: stops.map(([id, name, indicator, locality, lat, lon]) => ({ id, name, indicator, locality, lat, lon })),
    })),
  }
}

// --- Live map ---------------------------------------------------------------------------------

// The largest box the map may ask for, in degrees: about 55 km by 45 km.
export const MAX_BOX_LAT = 0.5
export const MAX_BOX_LON = 0.8

// Parses "minLon,minLat,maxLon,maxLat"; null if malformed or too big.
export const parseBox = (text) => {
  const parts = String(text ?? '').split(',').map(Number)
  if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n))) return null
  const [minLon, minLat, maxLon, maxLat] = parts
  if (minLon >= maxLon || minLat >= maxLat || maxLat - minLat > MAX_BOX_LAT || maxLon - minLon > MAX_BOX_LON) return null
  if (minLat < 49 || maxLat > 61 || minLon < -9 || maxLon > 2.5) return null
  return { minLon, minLat, maxLon, maxLat }
}

// Vehicles from decodePositions(), labelled with their service. Positions older than STALE_MS
// are left out, and so are vehicles on a route the timetable doesn't know or in another `group`.
export const labelVehicles = (positions, services, now, { group = null, box = null } = {}) => {
  const vehicles = []
  for (const p of positions) {
    if (now - p.reportedAt > STALE_MS) continue
    if (box && (p.lat < box.minLat || p.lat > box.maxLat || p.lon < box.minLon || p.lon > box.maxLon)) continue
    const row = p.routeId ? services.routes[p.routeId] : null
    if (!row) continue
    const [line, operator, mode] = row
    if (group && groupOf(mode) !== group) continue
    vehicles.push({
      id: p.tripId && p.startDate ? `${p.tripId}:${p.startDate}` : p.id,
      tripId: p.tripId,
      date: p.startDate,
      routeId: p.routeId,
      line,
      mode,
      operator: operatorName(services, operator),
      lat: Math.round(p.lat * 1e5) / 1e5,
      lon: Math.round(p.lon * 1e5) / 1e5,
      bearing: p.bearing == null ? null : Math.round(p.bearing),
      reportedAt: new Date(p.reportedAt).toISOString(),
      vehicle: p.vehicle,
    })
  }
  return vehicles
}

// For a tapped vehicle: where it's heading and how late it is. `trip` is from store.trip();
// `position` is { lat, lon, reportedAt (ms) }; `date` the trip's service day.
export const vehicleTrip = (trip, date, position) => {
  const located = locateOnTrip(trip.s, position.lat, position.lon, (position.reportedAt - serviceDayStart(date)) / 1000)
  const onRoute = located && located.distance <= MAX_OFF_ROUTE_M
  return {
    destination: trip.h,
    routeId: trip.r,
    delayMinutes: onRoute ? Math.round(((position.reportedAt - serviceDayStart(date)) / 1000 - located.scheduledSecs) / 60) : null,
  }
}
