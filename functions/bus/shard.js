// Departures are split into many small files so a board only reads the stops near its own.
// Changing SHARDS needs a full rebuild; the build records it in current.json.
export const SHARDS = 2048

// Bump when the layout of the files changes; the API refuses files in another format.
export const FORMAT = 3

// FNV-1a: stable across runs and machines.
export const shardOf = (stopId, shards = SHARDS) => {
  let hash = 0x811c9dc5
  for (let i = 0; i < stopId.length; i++) {
    hash ^= stopId.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return (hash >>> 0) % shards
}

export const shardPath = (version, shard) => `bus/${version}/departures/${String(shard).padStart(4, '0')}.json.gz`
export const tripsPath = (version, shard) => `bus/${version}/trips/${String(shard).padStart(4, '0')}.json.gz`
// Services are far fewer than stops, so their files are split fewer ways.
export const ROUTE_SHARDS = 256

export const routesPath = (version, shard) => `bus/${version}/routes/${String(shard).padStart(3, '0')}.json.gz`
export const servicesPath = (version) => `bus/${version}/services.json.gz`
export const stopsPath = (version) => `bus/${version}/stops.json.gz`
export const CURRENT_PATH = 'bus/current.json'
