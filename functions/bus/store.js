import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { prepareIndex } from './api.js'
import { CURRENT_PATH, FORMAT, routesPath, servicesPath, shardOf, shardPath, stopsPath, tripsPath } from './shard.js'

const CURRENT_TTL_MS = 5 * 60_000
const MAX_CACHED_FILES = 400

export class NotBuiltError extends Error {
  constructor(message = 'Bus timetables have not been built yet') {
    super(message)
  }
}

// Reads the build output, from a local folder (emulator) or a Cloud Storage bucket,
// and keeps recently used files in memory for the life of the function instance.
export const createStore = ({ dir, bucket }) => {
  const read = dir ? (path) => readFile(join(dir, path)) : async (path) => (await bucket.file(path).download())[0]
  const readJson = async (path) => JSON.parse((path.endsWith('.gz') ? gunzipSync : (b) => b)(await read(path)))

  let current = null
  let currentAt = 0
  let index = null
  let services = null
  const files = new Map()

  // Parsed files by path, least recently used dropped first.
  const readCached = (path) => {
    let file = files.get(path)
    if (file) files.delete(path)
    else {
      file = readJson(path)
      file.catch(() => files.delete(path))
    }
    files.set(path, file)
    if (files.size > MAX_CACHED_FILES) files.delete(files.keys().next().value)
    return file
  }

  const getCurrent = async () => {
    if (!current || Date.now() - currentAt > CURRENT_TTL_MS) {
      try {
        current = await readJson(CURRENT_PATH)
      } catch (error) {
        if (error.code === 'ENOENT' || error.code === 404) throw new NotBuiltError()
        throw error
      }
      // Built by an older or newer version of this code: wait for the next build.
      if (current.format !== FORMAT) {
        current = null
        throw new NotBuiltError('Bus timetables are being rebuilt')
      }
      currentAt = Date.now()
    }
    return current
  }

  return {
    current: getCurrent,

    async index() {
      const { version } = await getCurrent()
      if (index?.version !== version) index = prepareIndex(await readJson(stopsPath(version)))
      return index
    },

    async shardFor(stopId) {
      const { version, shards: count } = await getCurrent()
      return readCached(shardPath(version, shardOf(stopId, count)))
    },

    // A trip as { r: route id, h: destination, s: [lat, lon, seconds, ...] }, or null if the build
    // has no such trip.
    async trip(tripId) {
      const { version, shards: count } = await getCurrent()
      const file = await readCached(tripsPath(version, shardOf(tripId, count)))
      return file.trips[tripId] ?? null
    },

    async tripStops(tripId) {
      return (await this.trip(tripId))?.s ?? null
    },

    // { dates, operators: { id: [name, noc] }, routes: { id: [line, operator, mode, areas, from, to, tripsToday] } }
    async services() {
      const { version } = await getCurrent()
      if (services?.version !== version) services = await readJson(servicesPath(version))
      return services
    },

    // A route's directions as [[direction, destination, trips, stops], ...], or null.
    async route(routeId) {
      const { version, routeShards } = await getCurrent()
      const file = await readCached(routesPath(version, shardOf(routeId, routeShards)))
      return file.routes[routeId] ?? null
    },
  }
}
