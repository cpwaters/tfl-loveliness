import { createWriteStream } from 'node:fs'
import { readFile, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { fileURLToPath } from 'node:url'
import { gunzipSync } from 'node:zlib'
import { initializeApp } from 'firebase-admin/app'
import { getStorage } from 'firebase-admin/storage'
import { onRequest } from 'firebase-functions/v2/https'
import { onSchedule } from 'firebase-functions/v2/scheduler'
import { defineBoolean, defineSecret, defineString } from 'firebase-functions/params'
import { logger } from 'firebase-functions'
import { finaliseBoard, nearbyStops, scheduledDepartures, searchStops } from './bus/api.js'
import { buildBusData } from './bus/build.js'
import { AREAS, REGIONS } from './bus/areas.js'
import { decodePositions } from './bus/gtfsrt.js'
import { createVehicleSource, liveEstimates } from './bus/live.js'
import { MODE_GROUPS, areaServices, labelVehicles, parseBox, serviceDetail, servicesOverview, vehicleTrip } from './bus/network.js'
import { NotBuiltError, createStore } from './bus/store.js'
import { tidyBoard, tidyDisruptions, tidyOperators } from './darwin.js'
import { STALE_S, parseTrainBox, trainsInBox } from './trains.js'

initializeApp()

const FUNCTIONS_DIR = fileURLToPath(new URL('.', import.meta.url))

// National Rail, from Rail Data Marketplace (RDM) products. Each product has its own consumer
// key, sent in an x-apikey header (the gateway rejects Basic auth). Set each with
//   firebase functions:secrets:set NAME
// and the endpoint URLs (from each product's Specification page) in functions/.env.
const DARWIN_API_KEY = defineSecret('DARWIN_API_KEY') // Live Departure Board
const DARWIN_ARRIVALS_API_KEY = defineSecret('DARWIN_ARRIVALS_API_KEY') // Live Arrival Board
const DISRUPTIONS_API_KEY = defineSecret('DISRUPTIONS_API_KEY') // Disruption list
const KB_TOC_API_KEY = defineSecret('KB_TOC_API_KEY') // Knowledgebase TOC data

// GetDepBoardWithDetails and GetArrBoardWithDetails, without the trailing /{crs}.
const DARWIN_BOARD_URL = defineString('DARWIN_BOARD_URL', {
  description: 'Rail Data Marketplace GetDepBoardWithDetails URL, without the trailing /{crs}',
})
const DARWIN_ARRIVALS_URL = defineString('DARWIN_ARRIVALS_URL', {
  description: 'Rail Data Marketplace GetArrBoardWithDetails URL, without the trailing /{crs}',
})
// GetDisruptionList, without the trailing /{CRSList}.
const DISRUPTIONS_URL = defineString('DISRUPTIONS_URL', {
  description: 'Rail Data Marketplace GetDisruptionList URL, without the trailing /{CRSList}',
})
// The Knowledgebase list of every train operator (tocs.xml).
const KB_TOCS_URL = defineString('KB_TOCS_URL', { description: 'Rail Data Marketplace Knowledgebase tocs.xml URL' })

// Serve fixtures/sample-*.json instead of calling Darwin (local development).
const DARWIN_USE_FIXTURE = defineBoolean('DARWIN_USE_FIXTURE', { default: false })

const BOARD_IN_PATH = /\/(departures|arrivals)\/([A-Za-z]{3})\/?$/
const DISRUPTIONS_IN_PATH = /\/disruptions\/([A-Za-z]{3})\/?$/
const OPERATORS_PATH = /\/operators\/?$/
const TRAINS_PATH = /\/trains\/?$/
const MAX_ROWS = 10
const TIMEOUT_MS = 10_000
const OPERATORS_TTL_MS = 24 * 3600_000

// Live train positions: written to Cloud Storage by the trains service (trains/ on a VM), or
// read from TRAINS_FILE (a local path) in the emulator.
const TRAINS_PATH_IN_BUCKET = 'rail/trains.json.gz'
const TRAINS_FILE = process.env.TRAINS_FILE ?? ''
const TRAINS_TTL_MS = 15_000
let trainsCache = null
const getTrains = async () => {
  if (!trainsCache || Date.now() - trainsCache.at > TRAINS_TTL_MS) {
    const loading = (TRAINS_FILE ? readFile(resolve(FUNCTIONS_DIR, TRAINS_FILE)) : getStorage().bucket().file(TRAINS_PATH_IN_BUCKET).download().then(([data]) => data))
      .then((data) => JSON.parse(gunzipSync(data)))
    trainsCache = { at: Date.now(), loading }
    loading.catch(() => {
      trainsCache = null
    })
  }
  return trainsCache.loading
}

class UpstreamError extends Error {
  constructor(status) {
    super(`Rail Data Marketplace responded with ${status}`)
    this.status = status
  }
}

const fetchRdm = async (url, key, accept = 'application/json') => {
  const response = await fetch(url, {
    headers: { 'x-apikey': key.value(), accept },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  if (!response.ok) throw new UpstreamError(response.status)
  return accept.includes('json') ? response.json() : response.text()
}

const BOARDS = {
  departures: { url: DARWIN_BOARD_URL, key: DARWIN_API_KEY, secret: 'DARWIN_API_KEY', product: 'Live Departure Board' },
  arrivals: { url: DARWIN_ARRIVALS_URL, key: DARWIN_ARRIVALS_API_KEY, secret: 'DARWIN_ARRIVALS_API_KEY', product: 'Live Arrival Board' },
}

const loadFixture = async (kind) =>
  JSON.parse(await readFile(new URL(`./fixtures/sample-${kind === 'arrivals' ? 'arrivals' : 'board'}.json`, import.meta.url), 'utf8'))

// The operator list barely changes: keep it for a day per instance.
let operatorsCache = null
const getOperators = async () => {
  if (!operatorsCache || Date.now() - operatorsCache.at > OPERATORS_TTL_MS) {
    const operators = tidyOperators(await fetchRdm(KB_TOCS_URL.value(), KB_TOC_API_KEY, 'application/xml'))
    operatorsCache = { at: Date.now(), operators }
  }
  return operatorsCache.operators
}

// GET /api/rail/departures/{CRS}, /api/rail/arrivals/{CRS}, /api/rail/disruptions/{CRS} and
// /api/rail/operators (via the Hosting rewrite, or without /api/rail directly).
export const rail = onRequest(
  {
    region: 'europe-west2',
    secrets: [DARWIN_API_KEY, DARWIN_ARRIVALS_API_KEY, DISRUPTIONS_API_KEY, KB_TOC_API_KEY],
    memory: '256MiB',
    maxInstances: 5,
    timeoutSeconds: 20,
  },
  async (req, res) => {
    if (req.method !== 'GET') {
      res.set('Allow', 'GET').status(405).json({ error: 'Method not allowed' })
      return
    }

    const [, kind, boardCrs] = req.path.match(BOARD_IN_PATH) ?? []
    const disruptionsCrs = req.path.match(DISRUPTIONS_IN_PATH)?.[1]
    const crs = (boardCrs ?? disruptionsCrs)?.toUpperCase()
    const what =
      kind ??
      (disruptionsCrs ? 'disruptions' : OPERATORS_PATH.test(req.path) ? 'operators' : TRAINS_PATH.test(req.path) ? 'trains' : null)
    if (!what) {
      res.status(404).json({ error: 'Use /api/rail/departures/{CRS}, /arrivals/{CRS}, /disruptions/{CRS}, /operators or /trains' })
      return
    }

    if (what === 'trains') {
      const box = req.query.bbox === undefined ? null : parseTrainBox(req.query.bbox)
      if (req.query.bbox !== undefined && !box) {
        res.status(400).json({ error: 'bbox must be minLon,minLat,maxLon,maxLat, at most 5° by 3°' })
        return
      }
      try {
        const file = await getTrains()
        const nowS = Date.now() / 1000
        const stale = nowS - Date.parse(file.generatedAt) / 1000 > STALE_S
        res.set('Cache-Control', 'public, max-age=10, s-maxage=10')
        res.json({ trains: stale ? [] : trainsInBox(file, nowS, box), live: stale ? 'stale' : 'ok', snapshotAt: file.generatedAt })
      } catch (error) {
        logger.warn('Live train positions unavailable', { reason: error.message })
        res.set('Cache-Control', 'no-store')
        res.status(503).json({ error: 'Live train positions are unavailable right now' })
      }
      return
    }

    try {
      if (what === 'operators') {
        res.set('Cache-Control', 'public, max-age=86400, s-maxage=86400')
        res.json({ operators: await getOperators() })
        return
      }

      if (what === 'disruptions') {
        const response = await fetchRdm(`${DISRUPTIONS_URL.value()}/${crs}`, DISRUPTIONS_API_KEY)
        res.set('Cache-Control', 'public, max-age=120, s-maxage=300')
        res.json({ crs, disruptions: tidyDisruptions(response, crs) })
        return
      }

      if (DARWIN_USE_FIXTURE.value()) {
        const board = tidyBoard(await loadFixture(kind))
        res.set('Cache-Control', 'no-store')
        res.json({ ...board, kind, station: { name: `Sample data (${crs})`, crs }, sample: true })
        return
      }
      const { url, key } = BOARDS[kind]
      // Let the Hosting CDN absorb repeat requests for the same station.
      res.set('Cache-Control', 'public, max-age=15, s-maxage=20, stale-while-revalidate=20')
      res.json({ ...tidyBoard(await fetchRdm(`${url.value()}/${crs}?numRows=${MAX_ROWS}`, key)), kind })
    } catch (error) {
      const board = BOARDS[what]
      const secret = board?.secret ?? (what === 'disruptions' ? 'DISRUPTIONS_API_KEY' : 'KB_TOC_API_KEY')
      logger.error('Rail Data Marketplace request failed', {
        what,
        crs: crs ?? null,
        status: error.status ?? null,
        reason: error.message,
        code: error.cause?.code ?? null,
        hint: [401, 403].includes(error.status) ? `Key rejected - check ${secret} is the key for this product` : undefined,
      })
      const notFound = error.status === 404 && crs
      res.set('Cache-Control', 'no-store')
      res.status(notFound ? 404 : 502).json({
        error: notFound ? `No station with code ${crs}` : 'Live rail data is unavailable right now',
      })
    }
  },
)

// ---------------------------------------------------------------------------------------------
// Buses across Great Britain, from the Bus Open Data Service (BODS) timetables.

// Where the nightly build gets its data. The GTFS URL can point at one region for testing,
// e.g. .../gtfs-file/north_west/.
const BUS_GTFS_URL = defineString('BUS_GTFS_URL', {
  default: 'https://data.bus-data.dft.gov.uk/timetable/download/gtfs-file/all/',
})
const NAPTAN_URL = 'https://naptan.api.dft.gov.uk/v1/access-nodes?dataFormat=csv'

// BODS API key (account settings on data.bus-data.dft.gov.uk), for live bus positions. Set with:
//   firebase functions:secrets:set BODS_API_KEY
const BODS_API_KEY = defineSecret('BODS_API_KEY')
const BODS_GTFSRT_URL = 'https://data.bus-data.dft.gov.uk/api/v1/gtfsrtdatafeed/'

// Emulator only: read the build output from this folder (relative to functions/) instead of
// Cloud Storage. Set in functions/.env.local; create it with `npm run bus:build` in functions/.
// A plain environment variable rather than a param, so deploys don't prompt for it.
const BUS_DATA_DIR = process.env.BUS_DATA_DIR ?? ''

const STOP_IN_PATH = /\/departures\/([0-9A-Za-z]{4,20})\/?$/
const STOPS_PATH = /\/stops\/?$/
const SERVICES_PATH = /\/services\/?$/
const SERVICE_IN_PATH = /\/services\/([\w.:-]{1,80})\/?$/
const VEHICLES_PATH = /\/vehicles\/?$/
const TRIP_IN_PATH = /\/trips\/([\w.:-]{1,120})\/?$/

let busStore = null
const getBusStore = () =>
  (busStore ??= BUS_DATA_DIR
    ? createStore({ dir: resolve(FUNCTIONS_DIR, BUS_DATA_DIR) })
    : createStore({ bucket: getStorage().bucket() }))

// The BODS GTFS-RT feed, filtered by boundingBox or routeId (it refuses unfiltered requests).
const fetchBods = async (params) => {
  const url = new URL(BODS_GTFSRT_URL)
  for (const [name, value] of Object.entries(params)) url.searchParams.set(name, value)
  url.searchParams.set('api_key', BODS_API_KEY.value())
  const response = await fetch(url, { signal: AbortSignal.timeout(8_000) })
  if (!response.ok) throw new Error(`BODS location feed responded with ${response.status}`)
  return Buffer.from(await response.arrayBuffer())
}

let vehicleSource = null
const getVehicles = (lat, lon) => (vehicleSource ??= createVehicleSource((boundingBox) => fetchBods({ boundingBox })))(lat, lon)

// Live map requests, shared between viewers for a few seconds. Boxes are widened to a 0.05°
// grid so nearby views ask BODS the same question.
const MAP_TTL_MS = 15_000
const MAP_CACHE_SIZE = 200
const mapFeeds = new Map()
const mapPositions = (params) => {
  const key = JSON.stringify(params)
  const hit = mapFeeds.get(key)
  if (hit && Date.now() - hit.at < MAP_TTL_MS) return hit.positions
  const positions = fetchBods(params).then(decodePositions)
  mapFeeds.set(key, { at: Date.now(), positions })
  positions.catch(() => mapFeeds.delete(key))
  if (mapFeeds.size > MAP_CACHE_SIZE) mapFeeds.delete(mapFeeds.keys().next().value)
  return positions
}
const gridBox = ({ minLon, minLat, maxLon, maxLat }) => {
  const down = (n) => (Math.floor(n * 20) / 20).toFixed(2)
  const up = (n) => (Math.ceil(n * 20) / 20).toFixed(2)
  return [down(minLon), down(minLat), up(maxLon), up(maxLat)].join(',')
}

const AREA_DATA = { areas: AREAS, regions: REGIONS }
const modeGroup = (value) => (value === undefined || value === '' ? 'bus' : MODE_GROUPS[value] ? value : null)

const coordinate = (value, max) => {
  const n = Number(value)
  return value !== undefined && value !== '' && Number.isFinite(n) && Math.abs(n) <= max ? n : null
}

// GET /api/bus/stops?q=text | ?lat=..&lon=..
// GET /api/bus/departures/{ATCO code}
// GET /api/bus/services?mode=bus|tram[&area={admin area code}]
// GET /api/bus/services/{route id}
// GET /api/bus/vehicles?bbox=minLon,minLat,maxLon,maxLat[&mode=bus|tram] | ?route={route id}
// GET /api/bus/trips/{trip id}?date=YYYYMMDD&lat=..&lon=..&at=ISO time
export const bus = onRequest(
  { region: 'europe-west2', secrets: [BODS_API_KEY], memory: '1GiB', maxInstances: 5, timeoutSeconds: 30 },
  async (req, res) => {
    if (req.method !== 'GET') {
      res.set('Allow', 'GET').status(405).json({ error: 'Method not allowed' })
      return
    }

    try {
      const store = getBusStore()
      const stopId = req.path.match(STOP_IN_PATH)?.[1]

      if (stopId) {
        const now = Date.now()
        const scheduled = scheduledDepartures(await store.shardFor(stopId), stopId, now)
        if (!scheduled) {
          res.set('Cache-Control', 'public, max-age=300')
          res.status(404).json({ error: `No bus stop with code ${stopId}` })
          return
        }

        // Live positions are a bonus: if BODS is down, the timetable still shows.
        let estimates = new Map()
        let live = 'ok'
        try {
          estimates = await liveEstimates(scheduled.departures, now, {
            getVehicles: () => getVehicles(scheduled.stop.lat, scheduled.stop.lon),
            getTripStops: (tripId) => store.tripStops(tripId),
          })
        } catch (error) {
          live = 'unavailable'
          logger.warn('Live bus positions unavailable', { stopId, reason: error.message })
        }

        res.set('Cache-Control', 'public, max-age=20, s-maxage=20')
        res.json({
          ...finaliseBoard(scheduled, estimates, now),
          live,
          generatedAt: new Date(now).toISOString(),
          timetableVersion: (await store.current()).version,
        })
        return
      }

      if (STOPS_PATH.test(req.path)) {
        const index = await store.index()
        const lat = coordinate(req.query.lat, 90)
        const lon = coordinate(req.query.lon, 180)
        const q = String(req.query.q ?? '').trim().slice(0, 80)
        let stops
        if (lat !== null && lon !== null) stops = nearbyStops(index, lat, lon)
        else if (q.length >= 2) stops = searchStops(index, q)
        else {
          res.status(400).json({ error: 'Give q (at least 2 characters) or lat and lon' })
          return
        }
        res.set('Cache-Control', 'public, max-age=3600, s-maxage=3600')
        res.json({ stops })
        return
      }

      if (SERVICES_PATH.test(req.path)) {
        const group = modeGroup(req.query.mode)
        if (!group) {
          res.status(400).json({ error: 'mode must be bus or tram' })
          return
        }
        const services = await store.services()
        const area = req.query.area === undefined ? null : String(req.query.area)
        const body = area ? areaServices(services, group, area, AREA_DATA) : servicesOverview(services, group, AREA_DATA)
        if (!body) {
          res.set('Cache-Control', 'public, max-age=300')
          res.status(404).json({ error: `No area with code ${area}` })
          return
        }
        res.set('Cache-Control', 'public, max-age=3600, s-maxage=3600')
        res.json({ ...body, timetableVersion: services.version })
        return
      }

      const routeId = req.path.match(SERVICE_IN_PATH)?.[1]
      if (routeId) {
        const services = await store.services()
        const body = services.routes[routeId] ? serviceDetail(services, routeId, await store.route(routeId), AREA_DATA) : null
        if (!body) {
          res.set('Cache-Control', 'public, max-age=300')
          res.status(404).json({ error: `No service with id ${routeId}` })
          return
        }
        res.set('Cache-Control', 'public, max-age=3600, s-maxage=3600')
        res.json({ ...body, timetableVersion: services.version })
        return
      }

      if (VEHICLES_PATH.test(req.path)) {
        const now = Date.now()
        const route = req.query.route === undefined ? null : String(req.query.route)
        const box = route ? null : parseBox(req.query.bbox)
        if (route ? !/^[\w.:-]{1,80}$/.test(route) : !box) {
          res.status(400).json({ error: 'Give route={service id} or bbox=minLon,minLat,maxLon,maxLat (at most 0.8° by 0.5°)' })
          return
        }
        const group = route || !req.query.mode ? null : modeGroup(req.query.mode)
        const services = await store.services()
        const positions = await mapPositions(route ? { routeId: route } : { boundingBox: gridBox(box) })
        res.set('Cache-Control', 'public, max-age=10, s-maxage=10')
        res.json({ vehicles: labelVehicles(positions, services, now, { group, box }), generatedAt: new Date(now).toISOString() })
        return
      }

      const tripId = req.path.match(TRIP_IN_PATH)?.[1]
      if (tripId) {
        const date = String(req.query.date ?? '')
        const lat = coordinate(req.query.lat, 90)
        const lon = coordinate(req.query.lon, 180)
        const reportedAt = Date.parse(String(req.query.at ?? ''))
        if (!/^\d{8}$/.test(date) || lat === null || lon === null || !Number.isFinite(reportedAt)) {
          res.status(400).json({ error: 'Give date (YYYYMMDD), lat, lon and at (ISO time)' })
          return
        }
        const trip = await store.trip(tripId)
        if (!trip) {
          res.set('Cache-Control', 'public, max-age=300')
          res.status(404).json({ error: `No trip with id ${tripId}` })
          return
        }
        res.set('Cache-Control', 'public, max-age=20, s-maxage=20')
        res.json(vehicleTrip(trip, date, { lat, lon, reportedAt }))
        return
      }

      res.status(404).json({
        error: 'Use /api/bus/stops, /departures/{stop}, /services, /services/{id}, /vehicles or /trips/{id}',
      })
    } catch (error) {
      const notBuilt = error instanceof NotBuiltError
      if (!notBuilt) logger.error('Bus request failed', { path: req.path, reason: error.message })
      res.set('Cache-Control', 'no-store')
      res.status(503).json({ error: notBuilt ? error.message : 'Bus times are unavailable right now' })
    }
  },
)

const download = async (url) => {
  const response = await fetch(url, { signal: AbortSignal.timeout(20 * 60_000) })
  if (!response.ok) throw new Error(`${url} responded with ${response.status}`)
  return Readable.fromWeb(response.body)
}

// Keep the newest build and the one before it (pages may still be reading it); delete the rest.
const removeOldBuilds = async (bucket, keep) => {
  const [files] = await bucket.getFiles({ prefix: 'bus/', autoPaginate: true })
  const versions = [...new Set(files.map((f) => f.name.split('/')[1]).filter((v) => /^\d{8}T\d{6}$/.test(v)))].sort()
  const keepSet = new Set([keep, ...versions.filter((v) => v < keep).slice(-1)])
  for (const version of versions) {
    if (!keepSet.has(version)) await bucket.deleteFiles({ prefix: `bus/${version}/` })
  }
}

// Every morning, after BODS refreshes its timetables (around 06:00), rebuild the bus data.
// Runs next to the Storage bucket (us-east1, in the no-cost tier), so its ~500 MB of writes
// stay in one region. To run it now: Google Cloud console > Cloud Scheduler >
// firebase-schedule-busTimetable-us-east1 > Force run.
export const busTimetable = onSchedule(
  {
    schedule: '30 7 * * *',
    timeZone: 'Europe/London',
    region: 'us-east1',
    memory: '8GiB',
    cpu: 2,
    timeoutSeconds: 1800,
    retryCount: 1,
  },
  async () => {
    const bucket = getStorage().bucket()
    // The zip is read from a file (see readGtfs). /tmp is held in memory, so it is deleted as
    // soon as it has been read.
    const zipPath = join(tmpdir(), 'bods-gtfs.zip')
    const removeZip = () => rm(zipPath, { force: true })

    const current = await buildBusData({
      openGtfs: async () => {
        const started = Date.now()
        await pipeline(await download(BUS_GTFS_URL.value()), createWriteStream(zipPath))
        const { size } = await stat(zipPath)
        logger.info(`GTFS zip: ${(size / 1048576).toFixed(0)} MB downloaded in ${((Date.now() - started) / 1000).toFixed(0)}s`)
        return zipPath
      },
      afterGtfs: removeZip,
      openNaptan: () => download(NAPTAN_URL),
      write: (path, data) =>
        bucket.file(path).save(data, {
          resumable: false,
          contentType: path.endsWith('.gz') ? 'application/gzip' : 'application/json',
          metadata: { cacheControl: 'no-cache' },
        }),
      log: (message) => logger.info(message),
    }).finally(removeZip)
    await removeOldBuilds(bucket, current.version)
    logger.info('Bus timetable build complete', current)
  },
)
