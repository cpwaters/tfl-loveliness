import { gzipSync } from 'node:zlib'
import { promisify } from 'node:util'
import yauzl from 'yauzl'
import { serviceMasks } from './calendar.js'
import { eachRow, parseGtfsTime } from './csv.js'
import { buildServices } from './services.js'
import {
  CURRENT_PATH,
  FORMAT,
  ROUTE_SHARDS,
  SHARDS,
  routesPath,
  servicesPath,
  shardOf,
  shardPath,
  stopsPath,
  tripsPath,
} from './shard.js'
import { addDays, londonDate } from './time.js'

// Turns the BODS GTFS timetable (and NaPTAN stop details) into the files the bus API serves:
//   bus/{version}/stops.json.gz               every served stop, for search
//   bus/{version}/departures/{shard}.json.gz  each stop's departures for the next three days
//   bus/{version}/trips/{shard}.json.gz       each trip's route, destination and stops (position and
//                                             time), for live times and the live map
//   bus/{version}/services.json.gz            every route: operator, mode, areas, ends
//   bus/{version}/routes/{shard}.json.gz      each route's stops in each direction
//   bus/current.json                          points at the newest complete version
// Three days are kept so the boards still work if one nightly build fails.
export const DAYS = 3

const MODES = { 0: 'tram', 1: 'metro', 2: 'rail', 3: 'bus', 4: 'ferry', 5: 'tram', 6: 'cable car', 200: 'coach' }

export const modeOf = (routeType) => {
  const type = +routeType
  if (MODES[type]) return MODES[type]
  if (type >= 200 && type < 300) return 'coach'
  if (type >= 900 && type < 1000) return 'tram'
  if (type >= 1000 && type < 1300) return 'ferry'
  return 'bus'
}

// A growable typed array, so tens of millions of stop times fit in memory.
class Column {
  constructor(Type, capacity = 1 << 20) {
    this.Type = Type
    this.data = new Type(capacity)
    this.length = 0
  }

  push(value) {
    if (this.length === this.data.length) {
      const grown = new this.Type(this.data.length * 2)
      grown.set(this.data)
      this.data = grown
    }
    this.data[this.length++] = value
  }
}

const pick = (row, columns, names) => Object.fromEntries(names.map((name) => [name, row[columns[name]] ?? '']))

const CALENDAR_COLUMNS = [
  'service_id', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday', 'start_date', 'end_date',
]

// Read in this order, whatever the order in the zip: trips are filtered by the calendars, and
// stop times by the trips and stops. shapes.txt (the biggest file) is never read.
const READ_ORDER = [
  'agency.txt',
  'routes.txt',
  'stops.txt',
  'calendar.txt',
  'calendar_dates.txt',
  'trips.txt',
  'stop_times.txt',
  'feed_info.txt',
]
const REQUIRED = ['stops.txt', 'routes.txt', 'trips.txt', 'stop_times.txt']

// The national zip has entries over 4 GB (ZIP64), which streaming readers get wrong, so it is
// read from a file (or, in tests, a buffer) using its central directory.
const openZip = (source) =>
  promisify(typeof source === 'string' ? yauzl.open : yauzl.fromBuffer)(source, { lazyEntries: true, autoClose: false })

const listEntries = (zip) =>
  new Promise((resolve, reject) => {
    const entries = new Map()
    zip.on('entry', (entry) => {
      entries.set(entry.fileName, entry)
      zip.readEntry()
    })
    zip.on('end', () => resolve(entries))
    zip.on('error', reject)
    zip.readEntry()
  })

export const readNaptan = async (stream) => {
  const stops = new Map()
  await eachRow(stream, (row, c) => {
    if (row[c.Status] && row[c.Status] !== 'active') return
    stops.set(row[c.ATCOCode], {
      name: row[c.CommonName] ?? '',
      indicator: row[c.Indicator] ?? '',
      locality: row[c.LocalityName] ?? '',
    })
  })
  return stops
}

// `source` is the path of a GTFS zip, or a Buffer holding one.
export const readGtfs = async (source, dates, log = () => {}) => {
  const agencies = new Map()
  const nocs = new Map()
  const routes = new Map()
  const stops = []
  const stopIndex = new Map()
  const trips = []
  const tripIndex = new Map()
  const calendar = []
  const exceptions = []
  const times = {
    trip: new Column(Uint32Array),
    stop: new Column(Uint32Array),
    secs: new Column(Uint32Array),
    seq: new Column(Uint32Array),
    pickup: new Column(Uint8Array),
  }
  let masks = null
  let lastSeq = null
  let lastStop = null
  let served = null
  let feedVersion = null

  const handlers = {
    'agency.txt': (row, c) => {
      agencies.set(row[c.agency_id], row[c.agency_name])
      nocs.set(row[c.agency_id], row[c.agency_noc] ?? '')
    },
    'routes.txt': (row, c) =>
      routes.set(row[c.route_id], {
        line: row[c.route_short_name] || row[c.route_long_name] || '',
        agency: row[c.agency_id],
        mode: modeOf(row[c.route_type]),
      }),
    'stops.txt': (row, c) => {
      const type = row[c.location_type]
      if (type && type !== '0') return // stations and entrances: departures use their platforms
      stopIndex.set(row[c.stop_id], stops.length)
      stops.push({ id: row[c.stop_id], name: row[c.stop_name], lat: +row[c.stop_lat], lon: +row[c.stop_lon] })
    },
    'calendar.txt': (row, c) => calendar.push(pick(row, c, CALENDAR_COLUMNS)),
    'calendar_dates.txt': (row, c) => exceptions.push(pick(row, c, ['service_id', 'date', 'exception_type'])),
    'trips.txt': (row, c) => {
      masks ??= serviceMasks(calendar, exceptions, dates)
      const mask = masks.get(row[c.service_id]) ?? 0
      if (!mask) return // not running in the next few days
      tripIndex.set(row[c.trip_id], trips.length)
      trips.push({
        id: row[c.trip_id],
        route: row[c.route_id],
        headsign: row[c.trip_headsign] ?? '',
        direction: row[c.direction_id] ?? '',
        mask,
      })
    },
    'stop_times.txt': (row, c) => {
      const stop = stopIndex.get(row[c.stop_id])
      if (stop === undefined) return
      served[stop] = 1
      const trip = tripIndex.get(row[c.trip_id])
      if (trip === undefined) return
      const seq = +row[c.stop_sequence]
      times.trip.push(trip)
      times.stop.push(stop)
      times.secs.push(parseGtfsTime(row[c.departure_time] || row[c.arrival_time]))
      times.seq.push(seq)
      times.pickup.push(row[c.pickup_type] === '1' ? 0 : 1)
      if (seq >= lastSeq[trip]) {
        lastSeq[trip] = seq
        lastStop[trip] = stop
      }
    },
    'feed_info.txt': (row, c) => {
      feedVersion = row[c.feed_version] ?? null
    },
  }

  const zip = await openZip(source)
  try {
    const entries = await listEntries(zip)
    const missing = REQUIRED.filter((name) => !entries.has(name))
    if (missing.length) throw new Error(`GTFS zip has no ${missing.join(', ')}`)
    const openEntry = promisify(zip.openReadStream.bind(zip))

    for (const name of READ_ORDER) {
      const entry = entries.get(name)
      if (!entry) continue
      if (name === 'stop_times.txt') {
        lastSeq = new Int32Array(trips.length).fill(-1)
        lastStop = new Uint32Array(trips.length)
        served = new Uint8Array(stops.length)
      }
      const started = Date.now()
      await eachRow(await openEntry(entry), handlers[name])
      const mb = (entry.uncompressedSize / 1048576).toFixed(0)
      log(`${name}: ${mb} MB read in ${((Date.now() - started) / 1000).toFixed(1)}s`)
    }
  } finally {
    zip.close()
  }

  return { agencies, nocs, routes, stops, trips, times, lastSeq, lastStop, served, feedVersion }
}

const round = (n) => Math.round(n * 1e5) / 1e5

// Sort lines the way people read them: 2, 7, 42, 42A, 192, X50.
const byLine = (a, b) => a.localeCompare(b, 'en', { numeric: true })

// Yields { path, data } for every output file except current.json.
export function* buildFiles(feed, naptan, { dates, version }) {
  const { agencies, nocs, routes, stops, trips, times, lastSeq, lastStop, served } = feed
  const n = times.trip.length
  const trip = times.trip.data
  const stop = times.stop.data
  const secs = times.secs.data
  const seq = times.seq.data
  const pickup = times.pickup.data

  // A departure: passengers can board, and the trip carries on from here.
  const departs = (i) => pickup[i] === 1 && seq[i] !== lastSeq[trip[i]]

  // Each trip's stop times in order (counting sort by trip, then by sequence), and each stop
  // time's position along its trip.
  const tripStart = new Uint32Array(trips.length + 1)
  for (let i = 0; i < n; i++) tripStart[trip[i] + 1]++
  for (let t = 0; t < trips.length; t++) tripStart[t + 1] += tripStart[t]
  const tripOrder = new Uint32Array(n)
  const tripFill = tripStart.slice(0, trips.length)
  for (let i = 0; i < n; i++) tripOrder[tripFill[trip[i]]++] = i
  const position = new Uint16Array(n)
  for (let t = 0; t < trips.length; t++) {
    const slice = tripOrder.subarray(tripStart[t], tripStart[t + 1])
    slice.sort((a, b) => seq[a] - seq[b])
    slice.forEach((i, k) => {
      position[i] = k
    })
  }

  // Group departures by stop (counting sort), then order each stop's by time.
  const start = new Uint32Array(stops.length + 1)
  for (let i = 0; i < n; i++) if (departs(i)) start[stop[i] + 1]++
  for (let s = 0; s < stops.length; s++) start[s + 1] += start[s]
  const order = new Uint32Array(start[stops.length])
  const fill = start.slice(0, stops.length)
  for (let i = 0; i < n; i++) if (departs(i)) order[fill[stop[i]]++] = i
  for (let s = 0; s < stops.length; s++) {
    if (start[s + 1] - start[s] > 1) order.subarray(start[s], start[s + 1]).sort((a, b) => secs[a] - secs[b])
  }

  const meta = (s) => {
    const info = naptan.get(stops[s].id)
    return [stops[s].name || info?.name || stops[s].id, info?.indicator ?? '', info?.locality ?? '', round(stops[s].lat), round(stops[s].lon)]
  }

  const stopsOf = (t) => Array.from(tripOrder.subarray(tripStart[t], tripStart[t + 1]), (i) => stop[i])
  const place = (s) => naptan.get(stops[s].id)?.locality || stops[s].name
  const destinationOf = (t) => trips[t].headsign || stops[lastStop[t]]?.name || ''

  const tripRow = (t) => {
    const route = routes.get(trips[t].route) ?? { line: '', agency: '', mode: 'bus' }
    return [route.line, destinationOf(t), agencies.get(route.agency) ?? '', route.mode, trips[t].id]
  }

  const byShard = Array.from({ length: SHARDS }, () => [])
  const index = []

  for (let s = 0; s < stops.length; s++) {
    if (!served[s]) continue
    byShard[shardOf(stops[s].id)].push(s)
    const lines = new Set()
    for (let k = start[s]; k < start[s + 1]; k++) {
      const line = routes.get(trips[trip[order[k]]].route)?.line
      if (line) lines.add(line)
    }
    index.push([stops[s].id, ...meta(s), [...lines].sort(byLine)])
  }

  yield { path: stopsPath(version), data: gzipSync(JSON.stringify({ format: FORMAT, version, stops: index })) }

  for (let shard = 0; shard < SHARDS; shard++) {
    const localTrips = new Map()
    const tripRows = []
    const shardStops = {}
    for (const s of byShard[shard]) {
      const perDate = dates.map(() => [])
      for (let k = start[s]; k < start[s + 1]; k++) {
        const i = order[k]
        let local = localTrips.get(trip[i])
        if (local === undefined) {
          local = tripRows.length
          localTrips.set(trip[i], local)
          tripRows.push(tripRow(trip[i]))
        }
        const mask = trips[trip[i]].mask
        for (let d = 0; d < dates.length; d++) if (mask & (1 << d)) perDate[d].push(secs[i], local, position[i])
      }
      shardStops[stops[s].id] = { m: meta(s), d: perDate }
    }
    const body = { format: FORMAT, version, dates, trips: tripRows, stops: shardStops }
    yield { path: shardPath(version, shard), data: gzipSync(JSON.stringify(body)) }
  }

  // Services: a summary of every route, then each route's stops per direction.
  const services = buildServices({ feed, tripStart, tripOrder, stopsOf, place })
  const operators = {}
  const summary = {}
  const routesByShard = Array.from({ length: ROUTE_SHARDS }, () => ({}))
  for (const [routeId, service] of services) {
    operators[service.agency] ??= [agencies.get(service.agency) ?? '', nocs.get(service.agency) ?? '']
    const { line, agency, mode, areas, from, to, tripsToday, circular } = service
    summary[routeId] = [line, agency, mode, areas, from, to, tripsToday, circular ? 1 : 0]
    routesByShard[shardOf(routeId, ROUTE_SHARDS)][routeId] = service.directions.map(({ direction, destination, trips: count, stops: list }) => [
      direction,
      destination,
      count,
      list.map((s) => [stops[s].id, ...meta(s)]),
    ])
  }
  yield { path: servicesPath(version), data: gzipSync(JSON.stringify({ format: FORMAT, version, dates, operators, routes: summary })) }
  for (let shard = 0; shard < ROUTE_SHARDS; shard++) {
    const body = { format: FORMAT, version, routes: routesByShard[shard] }
    yield { path: routesPath(version, shard), data: gzipSync(JSON.stringify(body)) }
  }

  // Trips: route id, destination and [lat, lon, seconds, lat, lon, seconds, ...] for every stop.
  const tripsByShard = Array.from({ length: SHARDS }, () => [])
  for (let t = 0; t < trips.length; t++) tripsByShard[shardOf(trips[t].id)].push(t)
  for (let shard = 0; shard < SHARDS; shard++) {
    const shardTrips = {}
    for (const t of tripsByShard[shard]) {
      const flat = []
      for (let k = tripStart[t]; k < tripStart[t + 1]; k++) {
        const i = tripOrder[k]
        flat.push(round(stops[stop[i]].lat), round(stops[stop[i]].lon), secs[i])
      }
      shardTrips[trips[t].id] = { r: trips[t].route, h: destinationOf(t), s: flat }
    }
    yield { path: tripsPath(version, shard), data: gzipSync(JSON.stringify({ format: FORMAT, version, trips: shardTrips })) }
  }
}

// Runs `task` over `items` with at most `limit` in flight.
const pool = async (items, limit, task) => {
  const running = new Set()
  for (const item of items) {
    const p = task(item).finally(() => running.delete(p))
    running.add(p)
    if (running.size >= limit) await Promise.race(running)
  }
  await Promise.all(running)
}

// openGtfs resolves to a GTFS zip (file path or Buffer); openNaptan to a readable CSV stream;
// write(path, buffer) stores a file.
// afterGtfs() runs once the zip has been read, e.g. to delete a downloaded copy.
export const buildBusData = async ({ openGtfs, openNaptan, write, afterGtfs, now = Date.now(), log = () => {} }) => {
  const today = londonDate(now)
  const dates = Array.from({ length: DAYS }, (_, i) => addDays(today, i))
  const version = new Date(now).toISOString().replace(/[-:]/g, '').slice(0, 15)

  const naptan = await readNaptan(await openNaptan())
  log(`NaPTAN: ${naptan.size} stops`)

  const feed = await readGtfs(await openGtfs(), dates, log)
  await afterGtfs?.()
  log(`GTFS: ${feed.stops.length} stops, ${feed.trips.length} trips running ${dates.join(', ')}, ${feed.times.trip.length} stop times`)

  const started = Date.now()
  let bytes = 0
  await pool(buildFiles(feed, naptan, { dates, version }), 32, async ({ path, data }) => {
    bytes += data.length
    await write(path, data)
  })
  log(`Wrote ${2 * SHARDS + ROUTE_SHARDS + 2} files (${(bytes / 1048576).toFixed(1)} MB) in ${((Date.now() - started) / 1000).toFixed(1)}s`)

  const current = { format: FORMAT, version, shards: SHARDS, routeShards: ROUTE_SHARDS, dates, feedVersion: feed.feedVersion, builtAt: new Date(now).toISOString() }
  await write(CURRENT_PATH, Buffer.from(JSON.stringify(current)))
  return current
}
